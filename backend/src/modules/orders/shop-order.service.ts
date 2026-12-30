import { prisma } from '../../config/prisma';
import { Prisma } from '../../generated/prisma/client';
import { OrderPaymentStatus, ShopOrderStatus } from '../../generated/prisma/enums';
import { AppError } from '../../utils/AppError';
import { buildPagination, toSkipTake } from '../../utils/pagination';
import { notifyShopOrderProgress } from '../notifications/notification.events';
import { canTransition, SHOP_ORDER_TRANSITIONS } from './order.rules';
import {
  cancelShopOrders,
  deductStockForItems,
  lockOrderRow,
  orderItemSelect,
  syncOrderStatus,
  toOrderItemView,
} from './order.shared';
import type { ListShopOrdersQuery, UpdateShopOrderStatusInput } from './order.types';
import { sendAutomaticRefund } from '../payments/payment.refund';

/**
 * Shop-facing order logic: a shop owner sees and fulfils the ShopOrders of
 * their own shops. They never see another shop's part of the same order.
 *
 * Every query here filters on `shop: { ownerId }`, so ownership is checked by
 * the database on every request, not by trusting an ID from the client.
 */

const shopOrderSelect = {
  id: true,
  orderId: true,
  shopId: true,
  shopName: true,
  subtotal: true,
  status: true,
  cancellationReason: true,
  cancelledAt: true,
  createdAt: true,
  updatedAt: true,
  items: { select: orderItemSelect, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
  order: {
    select: {
      orderNumber: true,
      createdAt: true,
      paymentStatus: true,
      deliveryName: true,
      deliveryPhone: true,
      deliveryAddress: true,
      deliveryCity: true,
      deliveryState: true,
      deliveryPincode: true,
    },
  },
} satisfies Prisma.ShopOrderSelect;

type ShopOrderRow = Prisma.ShopOrderGetPayload<{ select: typeof shopOrderSelect }>;

/**
 * What a shop owner sees: their own items and subtotal, plus where to deliver.
 * The order's overall total and the other shops' parts are deliberately left out.
 */
function toShopOrderView(row: ShopOrderRow) {
  return {
    id: row.id,
    orderId: row.orderId,
    orderNumber: row.order.orderNumber,
    status: row.status,
    // Whether the farmer has paid. An unpaid order can only be cancelled, not fulfilled.
    paymentStatus: row.order.paymentStatus,
    // The statuses this ShopOrder can be moved to next. Empty when it is finished.
    allowedNextStatuses:
      row.order.paymentStatus === OrderPaymentStatus.PAID
        ? SHOP_ORDER_TRANSITIONS[row.status]
        : SHOP_ORDER_TRANSITIONS[row.status].filter((s) => s === ShopOrderStatus.CANCELLED),
    subtotal: row.subtotal.toFixed(2),
    shop: { id: row.shopId, shopName: row.shopName },
    delivery: {
      name: row.order.deliveryName,
      phone: row.order.deliveryPhone,
      address: row.order.deliveryAddress,
      city: row.order.deliveryCity,
      state: row.order.deliveryState,
      pincode: row.order.deliveryPincode,
    },
    cancellationReason: row.cancellationReason,
    cancelledAt: row.cancelledAt,
    placedAt: row.order.createdAt,
    updatedAt: row.updatedAt,
    items: row.items.map(toOrderItemView),
  };
}

const SHOP_ORDER_NOT_FOUND = 'Shop order not found';

// ── Reading ──────────────────────────────────────────────────

/** ShopOrders of all the owner's shops, newest first, optionally for one shop or status. */
export async function listShopOrders(ownerId: string, query: ListShopOrdersQuery) {
  const { page, limit, shopId, status } = query;

  const where: Prisma.ShopOrderWhereInput = {
    shop: { ownerId },
    ...(shopId ? { shopId } : {}),
    ...(status ? { status } : {}),
  };

  const [total, rows] = await prisma.$transaction([
    prisma.shopOrder.count({ where }),
    prisma.shopOrder.findMany({
      where,
      select: shopOrderSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      ...toSkipTake(page, limit),
    }),
  ]);

  return {
    shopOrders: rows.map(toShopOrderView),
    pagination: buildPagination(page, limit, total),
  };
}

/** One ShopOrder. Another owner's gets the same 404 as one that does not exist. */
export async function getShopOrder(shopOrderId: string, ownerId: string) {
  const row = await prisma.shopOrder.findFirst({
    where: { id: shopOrderId, shop: { ownerId } },
    select: shopOrderSelect,
  });
  if (!row) {
    throw new AppError(404, SHOP_ORDER_NOT_FOUND);
  }
  return toShopOrderView(row);
}

// ── Fulfilment ───────────────────────────────────────────────

/**
 * Moves a ShopOrder to its next status. One transaction covers the status change,
 * the stock movement that goes with it, and the parent order's status:
 *
 *   (any move forward requires the order to be PAID)
 *   -> SHIPPED    the units leave the shop: stock and reserved both go down
 *   -> CANCELLED  the reserved units are given back
 *   anything else no stock movement
 */
export async function updateShopOrderStatus(
  shopOrderId: string,
  ownerId: string,
  input: UpdateShopOrderStatusInput,
) {
  const result = await prisma.$transaction(async (tx) => {
    // Ownership first: another owner's ShopOrder looks exactly like a missing one.
    const owned = await tx.shopOrder.findFirst({
      where: { id: shopOrderId, shop: { ownerId } },
      select: { id: true, orderId: true },
    });
    if (!owned) {
      throw new AppError(404, SHOP_ORDER_NOT_FOUND);
    }

    // Wait for any payment, expiry or cancellation of this order to finish, then
    // read the ShopOrder. From here on nothing else can change the order under us.
    await lockOrderRow(tx, owned.orderId);

    const current = await tx.shopOrder.findUniqueOrThrow({
      where: { id: owned.id },
      select: {
        id: true,
        orderId: true,
        status: true,
        order: { select: { paymentStatus: true } },
        items: { select: { inventoryId: true, quantity: true, productName: true } },
      },
    });

    // Work on an order starts only once it is paid for. Until then the shop can
    // do one thing: cancel.
    if (
      input.status !== ShopOrderStatus.CANCELLED &&
      current.order.paymentStatus !== OrderPaymentStatus.PAID
    ) {
      throw new AppError(
        409,
        'This order has not been paid for yet. You can start on it once the payment is received.',
      );
    }

    if (!canTransition(current.status, input.status)) {
      const allowed = SHOP_ORDER_TRANSITIONS[current.status];
      throw new AppError(
        409,
        allowed.length === 0
          ? `This order is ${current.status} and can no longer be changed`
          : `An order cannot go from ${current.status} to ${input.status}. Allowed next: ${allowed.join(', ')}.`,
      );
    }

    const changedMeanwhile = new AppError(
      409,
      'This order changed in the meantime. Reload it and try again.',
    );

    let refundId: string | null = null;
    if (input.status === ShopOrderStatus.CANCELLED) {
      const cancelled = await cancelShopOrders(
        tx,
        current.orderId,
        [current],
        `Cancelled by the shop: ${input.reason ?? 'no reason given'}`,
        'SHOP',
      );
      if (!cancelled) {
        throw changedMeanwhile;
      }
      refundId = cancelled.refundId;
    } else {
      // The UPDATE only matches while the status is still the one we read: a
      // second safety net on top of the order lock.
      const { count } = await tx.shopOrder.updateMany({
        where: { id: current.id, status: current.status },
        data: { status: input.status },
      });
      if (count === 0) {
        throw changedMeanwhile;
      }
      if (input.status === ShopOrderStatus.SHIPPED) {
        await deductStockForItems(tx, current.items);
      }
      await notifyShopOrderProgress(tx, current.id, input.status);
    }

    await syncOrderStatus(tx, current.orderId);

    const updated = await tx.shopOrder.findUniqueOrThrow({
      where: { id: current.id },
      select: shopOrderSelect,
    });
    return { view: toShopOrderView(updated), refundId };
  });

  // The shop cancelled a part the farmer had paid for: the refund was recorded
  // with the cancellation; send it to the gateway now (retried automatically if
  // that fails). The shop is not shown the farmer's payment details.
  if (result.refundId) {
    await sendAutomaticRefund(result.refundId);
  }
  return result.view;
}
