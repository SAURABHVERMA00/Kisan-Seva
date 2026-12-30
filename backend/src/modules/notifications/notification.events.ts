import { prisma } from '../../config/prisma';
import type { Prisma } from '../../generated/prisma/client';
import {
  NotificationReferenceType,
  NotificationType,
  OrderPaymentStatus,
  ShopOrderStatus,
  UserRole,
} from '../../generated/prisma/enums';
import {
  notifyInTransaction,
  notifyUsers,
  withSavepoint,
  type NotificationInput,
} from './notification.service';

/**
 * One function per business event. This is the only file that decides WHO is
 * told WHAT, and in which words.
 *
 * The shop, order, payment and inventory modules call these with a single line
 * and know nothing about titles, recipients, channels or providers. Each
 * function looks up what it needs itself, so the caller passes only an ID.
 *
 * Privacy rule for multi-shop orders: a shop owner is only ever told about
 * their own ShopOrder (their subtotal, their shop). Nothing about the other
 * shops in the same order, or the order's overall total, goes into their text.
 *
 * Functions taking `tx` run inside the caller's transaction and can never make
 * it fail (see notifyInTransaction).
 */

type Db = Prisma.TransactionClient;

const money = (amount: Prisma.Decimal) => `Rs ${amount.toFixed(2)}`;

/** Text written by a person or a gateway, tidied to end in exactly one full stop. */
const sentence = (text: string) => `${text.trim().replace(/[.\s]+$/, '')}.`;

async function getActiveAdminIds(db: Db): Promise<string[]> {
  const admins = await db.user.findMany({
    where: { role: UserRole.SUPER_ADMIN, isActive: true },
    select: { id: true },
  });
  return admins.map((admin) => admin.id);
}

// ── Shops ────────────────────────────────────────────────────

type ShopRef = { id: string; shopName: string; ownerId: string };

/**
 * A shop application is waiting for review: brand new, sent again after a
 * rejection, or sent back because the owner changed a key detail.
 * Tells the applicant it arrived, and tells every Super Admin there is work.
 */
export async function notifyShopAwaitingReview(
  tx: Db,
  shop: ShopRef,
  how: 'submitted' | 'resubmitted' | 'changed',
): Promise<void> {
  await withSavepoint(tx, async () => {
    const reference = { type: NotificationReferenceType.SHOP, id: shop.id };
    const ownerMessage = {
      submitted: `We received your application for "${shop.shopName}". We will let you know once it has been reviewed.`,
      resubmitted: `Your application for "${shop.shopName}" was sent for review again.`,
      changed: `You changed key details of "${shop.shopName}", so it must be approved again before it can sell.`,
    }[how];
    const adminIds = await getActiveAdminIds(tx);

    await notifyInTransaction(tx, [
      {
        userId: shop.ownerId,
        type: NotificationType.SHOP_APPLICATION_SUBMITTED,
        title: 'Shop application received',
        message: ownerMessage,
        reference,
        dedupeKey: 'unique',
      },
      ...adminIds.map((userId): NotificationInput => ({
        userId,
        type: NotificationType.SHOP_REVIEW_REQUIRED,
        title: 'Shop application to review',
        message: `"${shop.shopName}" is waiting for review.`,
        reference,
        dedupeKey: 'unique',
      })),
    ]);
  });
}

const SHOP_DECISIONS = {
  [NotificationType.SHOP_APPROVED]: {
    title: 'Shop approved',
    message: (name: string) => `"${name}" has been approved. You can now add inventory and sell.`,
  },
  [NotificationType.SHOP_REJECTED]: {
    title: 'Shop application rejected',
    message: (name: string, reason?: string) =>
      `Your application for "${name}" was rejected${reason ? `: ${sentence(reason)}` : '.'} You can correct it and resubmit.`,
  },
  [NotificationType.SHOP_SUSPENDED]: {
    title: 'Shop suspended',
    message: (name: string, reason?: string) =>
      `"${name}" has been suspended${reason ? `: ${sentence(reason)}` : '.'} It cannot sell until it is reactivated.`,
  },
  [NotificationType.SHOP_REACTIVATED]: {
    title: 'Shop reactivated',
    message: (name: string) => `"${name}" has been reactivated and can sell again.`,
  },
} as const;

/** A Super Admin approved, rejected, suspended or reactivated a shop: tell its owner. */
export async function notifyShopDecision(
  tx: Db,
  shop: ShopRef,
  type: keyof typeof SHOP_DECISIONS,
  reason?: string,
): Promise<void> {
  const text = SHOP_DECISIONS[type];
  await notifyInTransaction(tx, [
    {
      userId: shop.ownerId,
      type,
      title: text.title,
      message: text.message(shop.shopName, reason),
      reference: { type: NotificationReferenceType.SHOP, id: shop.id },
      // A shop can be suspended more than once; the status check in
      // shop.admin.service.ts already stops the same decision being made twice.
      dedupeKey: 'unique',
    },
  ]);
}

// ── Orders ───────────────────────────────────────────────────

/**
 * An order was placed. The farmer gets one notification for the order; each
 * shop owner gets one for their own ShopOrder only.
 */
export async function notifyOrderPlaced(tx: Db, orderId: string): Promise<void> {
  await withSavepoint(tx, async () => {
    const order = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      select: {
        id: true,
        orderNumber: true,
        userId: true,
        totalAmount: true,
        shopOrders: {
          select: { id: true, shopName: true, subtotal: true, shop: { select: { ownerId: true } } },
        },
      },
    });

    await notifyInTransaction(tx, [
      {
        userId: order.userId,
        type: NotificationType.ORDER_PLACED,
        title: 'Order placed',
        message: `Your order ${order.orderNumber} for ${money(order.totalAmount)} has been placed. Complete the payment to confirm it.`,
        reference: { type: NotificationReferenceType.ORDER, id: order.id },
      },
      ...order.shopOrders.map((shopOrder): NotificationInput => ({
        userId: shopOrder.shop.ownerId,
        type: NotificationType.NEW_SHOP_ORDER,
        title: 'New order received',
        message: `${shopOrder.shopName} received order ${order.orderNumber} worth ${money(shopOrder.subtotal)}. You can start on it once it has been paid.`,
        reference: { type: NotificationReferenceType.SHOP_ORDER, id: shopOrder.id },
      })),
    ]);
  });
}

const FULFILMENT_TEXT: Partial<
  Record<ShopOrderStatus, { type: NotificationType; title: string; verb: string }>
> = {
  [ShopOrderStatus.CONFIRMED]: {
    type: NotificationType.ORDER_CONFIRMED,
    title: 'Order confirmed',
    verb: 'has confirmed',
  },
  [ShopOrderStatus.PROCESSING]: {
    type: NotificationType.ORDER_PROCESSING,
    title: 'Order being prepared',
    verb: 'is preparing',
  },
  [ShopOrderStatus.SHIPPED]: {
    type: NotificationType.ORDER_SHIPPED,
    title: 'Order shipped',
    verb: 'has shipped',
  },
  [ShopOrderStatus.DELIVERED]: {
    type: NotificationType.ORDER_DELIVERED,
    title: 'Order delivered',
    verb: 'has delivered',
  },
};

async function findShopOrderParties(db: Db, shopOrderId: string) {
  return db.shopOrder.findUniqueOrThrow({
    where: { id: shopOrderId },
    select: {
      id: true,
      shopName: true,
      subtotal: true,
      shop: { select: { ownerId: true } },
      order: { select: { id: true, orderNumber: true, userId: true, paymentStatus: true } },
    },
  });
}

/**
 * A shop moved its part of an order forward: tell the farmer.
 * READY_FOR_DISPATCH is an internal step of the shop and is not announced.
 */
export async function notifyShopOrderProgress(
  tx: Db,
  shopOrderId: string,
  status: ShopOrderStatus,
): Promise<void> {
  const text = FULFILMENT_TEXT[status];
  if (!text) {
    return;
  }
  await withSavepoint(tx, async () => {
    const shopOrder = await findShopOrderParties(tx, shopOrderId);
    await notifyInTransaction(tx, [
      {
        userId: shopOrder.order.userId,
        type: text.type,
        title: text.title,
        message: `${shopOrder.shopName} ${text.verb} its part of your order ${shopOrder.order.orderNumber}.`,
        // The farmer opens the ORDER; the key is per ShopOrder, because each
        // shop of a multi-shop order reaches each status separately.
        reference: { type: NotificationReferenceType.ORDER, id: shopOrder.order.id },
        dedupeKey: `${text.type}:SHOP_ORDER:${shopOrder.id}`,
      },
    ]);
  });
}

/** Who cancelled decides who needs telling: everyone involved except the one who did it. */
export type CancelledBy = 'FARMER' | 'SHOP' | 'SYSTEM';

/**
 * One shop's part of an order was cancelled.
 *
 * If the order was already PAID, that part is refunded automatically by the
 * cancellation itself (payment.refund.ts), so the farmer is told a refund is
 * coming. Super Admins are only alerted if that refund later FAILS.
 */
export async function notifyShopOrderCancelled(
  tx: Db,
  shopOrderId: string,
  cancelledBy: CancelledBy,
  reason: string,
): Promise<void> {
  await withSavepoint(tx, async () => {
    const shopOrder = await findShopOrderParties(tx, shopOrderId);
    const { order } = shopOrder;
    const inputs: NotificationInput[] = [];
    // A paid part is refunded automatically (see payment.refund.ts).
    const refundNote =
      order.paymentStatus === OrderPaymentStatus.PAID
        ? ` The ${money(shopOrder.subtotal)} you paid for it will be refunded.`
        : '';

    if (cancelledBy !== 'FARMER') {
      inputs.push({
        userId: order.userId,
        type: NotificationType.ORDER_CANCELLED,
        title: 'Order cancelled',
        message: `${shopOrder.shopName}'s part of your order ${order.orderNumber} was cancelled. ${sentence(reason)}${refundNote}`,
        reference: { type: NotificationReferenceType.ORDER, id: order.id },
        dedupeKey: `${NotificationType.ORDER_CANCELLED}:SHOP_ORDER:${shopOrder.id}`,
      });
    }
    if (cancelledBy !== 'SHOP') {
      inputs.push({
        userId: shopOrder.shop.ownerId,
        type: NotificationType.ORDER_CANCELLED,
        title: 'Order cancelled',
        message: `Order ${order.orderNumber} for ${shopOrder.shopName} was cancelled. ${sentence(reason)} The reserved stock is available again.`,
        reference: { type: NotificationReferenceType.SHOP_ORDER, id: shopOrder.id },
      });
    }
    await notifyInTransaction(tx, inputs);
  });
}

// ── Payments ─────────────────────────────────────────────────

/**
 * An order has just been marked PAID. Call this ONLY from the transaction that
 * does so (payment.reconcile.ts), which runs after the gateway itself confirmed
 * the payment. The farmer is told, and each shop is told it can start.
 */
export async function notifyPaymentSucceeded(
  tx: Db,
  orderId: string,
  /** What was actually collected, as confirmed by the gateway. */
  amountPaid: Prisma.Decimal,
): Promise<void> {
  await withSavepoint(tx, async () => {
    const order = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      select: {
        id: true,
        orderNumber: true,
        userId: true,
        shopOrders: {
          where: { status: { not: ShopOrderStatus.CANCELLED } },
          select: { id: true, shopName: true, shop: { select: { ownerId: true } } },
        },
      },
    });

    await notifyInTransaction(tx, [
      {
        userId: order.userId,
        type: NotificationType.PAYMENT_SUCCESS,
        title: 'Payment received',
        message: `We received your payment of ${money(amountPaid)} for order ${order.orderNumber}.`,
        // Keyed on the order: an order is paid once, however many times the
        // verify request and the webhooks report it.
        reference: { type: NotificationReferenceType.ORDER, id: order.id },
      },
      ...order.shopOrders.map((shopOrder): NotificationInput => ({
        userId: shopOrder.shop.ownerId,
        type: NotificationType.PAYMENT_SUCCESS,
        title: 'Order paid',
        message: `Order ${order.orderNumber} for ${shopOrder.shopName} has been paid. You can now confirm it.`,
        reference: { type: NotificationReferenceType.SHOP_ORDER, id: shopOrder.id },
      })),
    ]);
  });
}

/**
 * A payment attempt failed (as reported by the gateway, never by the browser).
 * Keyed on the gateway's payment ID, so the verify request and the
 * payment.failed webhook reporting the same failure notify once.
 */
export async function notifyPaymentFailed(
  paymentId: string,
  gatewayPaymentId: string | null,
): Promise<void> {
  try {
    const payment = await prisma.payment.findUniqueOrThrow({
      where: { id: paymentId },
      select: {
        failureReason: true,
        order: { select: { id: true, orderNumber: true, userId: true } },
      },
    });
    await notifyUsers([
      {
        userId: payment.order.userId,
        type: NotificationType.PAYMENT_FAILED,
        title: 'Payment failed',
        message: `Your payment for order ${payment.order.orderNumber} did not go through. ${sentence(payment.failureReason ?? 'You can try again')}`,
        reference: { type: NotificationReferenceType.ORDER, id: payment.order.id },
        dedupeKey: `${NotificationType.PAYMENT_FAILED}:${gatewayPaymentId ?? paymentId}`,
      },
    ]);
  } catch (err) {
    console.error(
      '[notifications] Could not create a notification:',
      err instanceof Error ? err.message.trim().split('\n').pop() : err,
    );
  }
}

/**
 * The gateway confirmed a refund as processed, or reported that it failed.
 * A failure also goes to the Super Admins, because someone has to act on it.
 */
export async function notifyRefundResult(
  tx: Db,
  refundId: string,
  result: 'processed' | 'failed',
): Promise<void> {
  await withSavepoint(tx, async () => {
    const refund = await tx.refund.findUniqueOrThrow({
      where: { id: refundId },
      select: {
        id: true,
        amount: true,
        payment: {
          select: { id: true, order: { select: { id: true, orderNumber: true, userId: true } } },
        },
      },
    });
    const { order } = refund.payment;
    const orderReference = { type: NotificationReferenceType.ORDER, id: order.id };

    if (result === 'processed') {
      await notifyInTransaction(tx, [
        {
          userId: order.userId,
          type: NotificationType.PAYMENT_REFUNDED,
          title: 'Refund processed',
          message: `${money(refund.amount)} has been refunded for order ${order.orderNumber}. It can take a few days to show in your account.`,
          reference: orderReference,
          dedupeKey: `${NotificationType.PAYMENT_REFUNDED}:REFUND:${refund.id}`,
        },
      ]);
      return;
    }

    const adminIds = await getActiveAdminIds(tx);
    const dedupeKey = `${NotificationType.PAYMENT_REFUND_FAILED}:REFUND:${refund.id}`;
    await notifyInTransaction(tx, [
      {
        userId: order.userId,
        type: NotificationType.PAYMENT_REFUND_FAILED,
        title: 'Refund delayed',
        message: `A refund of ${money(refund.amount)} for order ${order.orderNumber} could not be completed. Our team has been informed; you do not need to do anything.`,
        reference: orderReference,
        dedupeKey,
      },
      ...adminIds.map((userId): NotificationInput => ({
        userId,
        type: NotificationType.PAYMENT_REFUND_FAILED,
        title: 'Refund failed',
        message: `A refund of ${money(refund.amount)} for order ${order.orderNumber} failed and needs attention.`,
        reference: { type: NotificationReferenceType.PAYMENT, id: refund.payment.id },
        dedupeKey,
      })),
    ]);
  });
}

// ── Inventory ────────────────────────────────────────────────

/**
 * Sends a low-stock alert when a listing's available stock is at or below its
 * threshold - once per dip, not once per request.
 *
 * `inventory.lowStockNotifiedAt` remembers that the owner was told:
 *
 *   available <= threshold and not told yet  -> set it, send ONE alert
 *   available <= threshold and already told  -> nothing
 *   available  > threshold (or off sale)     -> clear it, so the next dip alerts again
 *
 * The first step is a single UPDATE ... WHERE, so two orders arriving together
 * cannot both win it: exactly one alert is sent.
 */
async function syncLowStockAlert(db: Db, inventoryId: string): Promise<void> {
  const alerted = await db.$queryRaw<{ id: string }[]>`
    UPDATE "inventory"
    SET "lowStockNotifiedAt" = NOW() AT TIME ZONE 'UTC'
    WHERE "id" = ${inventoryId}::uuid
      AND "lowStockNotifiedAt" IS NULL
      AND "isAvailable" = true
      AND "stockQuantity" - "reservedQuantity" <= "lowStockThreshold"
    RETURNING "id"`;

  if (alerted.length === 0) {
    await db.$executeRaw`
      UPDATE "inventory"
      SET "lowStockNotifiedAt" = NULL
      WHERE "id" = ${inventoryId}::uuid
        AND "lowStockNotifiedAt" IS NOT NULL
        AND ("isAvailable" = false OR "stockQuantity" - "reservedQuantity" > "lowStockThreshold")`;
    return;
  }

  const listing = await db.inventory.findUniqueOrThrow({
    where: { id: inventoryId },
    select: {
      id: true,
      stockQuantity: true,
      reservedQuantity: true,
      product: { select: { name: true } },
      shop: { select: { shopName: true, ownerId: true } },
    },
  });
  const available = listing.stockQuantity - listing.reservedQuantity;

  await notifyInTransaction(db, [
    {
      userId: listing.shop.ownerId,
      type: NotificationType.LOW_STOCK_ALERT,
      title: 'Low stock',
      message: `${listing.product.name} at ${listing.shop.shopName} is running low: ${available} left to sell.`,
      reference: { type: NotificationReferenceType.INVENTORY, id: listing.id },
      // The flag above already guarantees one alert per dip.
      dedupeKey: 'unique',
    },
  ]);
}

/** Low-stock check as part of the caller's transaction (checkout, cancellation). */
export async function checkLowStockInTransaction(tx: Db, inventoryId: string): Promise<void> {
  await withSavepoint(tx, () => syncLowStockAlert(tx, inventoryId));
}

/** Low-stock check after a change that was already saved (the owner edited the listing). */
export async function checkLowStock(inventoryId: string): Promise<void> {
  try {
    await prisma.$transaction((tx) => syncLowStockAlert(tx, inventoryId));
  } catch (err) {
    console.error(
      '[notifications] Low-stock check failed:',
      err instanceof Error ? err.message.trim().split('\n').pop() : err,
    );
  }
}
