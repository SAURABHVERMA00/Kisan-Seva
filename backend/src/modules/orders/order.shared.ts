import { Prisma } from '../../generated/prisma/client';
import { ShopOrderStatus } from '../../generated/prisma/enums';
import { AppError } from '../../utils/AppError';
import { deductShippedStock, releaseReservedStock } from '../inventory/inventory.stock';
import {
  checkLowStockInTransaction,
  notifyShopOrderCancelled,
  type CancelledBy,
} from '../notifications/notification.events';
import { refundCancelledShopOrders } from '../payments/payment.refund';
import { deriveOrderStatus } from './order.rules';

/**
 * Pieces used by both order services: the farmer-facing one (order.service.ts)
 * and the shop-facing one (shop-order.service.ts).
 */

type Db = Prisma.TransactionClient;

// ── What we read and how we present it ───────────────────────

export const orderItemSelect = {
  id: true,
  inventoryId: true,
  productId: true,
  productName: true,
  productBrand: true,
  unit: true,
  unitPrice: true,
  quantity: true,
  subtotal: true,
} satisfies Prisma.OrderItemSelect;

type OrderItemRow = Prisma.OrderItemGetPayload<{ select: typeof orderItemSelect }>;

/** An order item as the API returns it. Money is text with two decimals, e.g. "270.50". */
export function toOrderItemView(item: OrderItemRow) {
  return {
    id: item.id,
    productId: item.productId,
    productName: item.productName,
    productBrand: item.productBrand,
    unit: item.unit,
    quantity: item.quantity,
    unitPrice: item.unitPrice.toFixed(2),
    subtotal: item.subtotal.toFixed(2),
  };
}

// ── Stock movements for a whole ShopOrder ────────────────────

type StockItem = { inventoryId: string | null; quantity: number; productName: string };
type ListedStockItem = StockItem & { inventoryId: string };

/**
 * The items that still have a listing, sorted by listing ID. Checkout reserves
 * stock in the same order, so two transactions touching the same listings
 * always lock them in the same sequence and can never wait on each other in a
 * circle (a deadlock). Items whose listing was deleted have nothing to update.
 */
function inLockOrder(items: StockItem[]): ListedStockItem[] {
  return items
    .filter((item): item is ListedStockItem => item.inventoryId !== null)
    .sort((a, b) => (a.inventoryId < b.inventoryId ? -1 : a.inventoryId > b.inventoryId ? 1 : 0));
}

/**
 * Locks one order row until the current transaction ends.
 *
 * Everything that changes what an order is worth or whether it is paid starts
 * by taking this lock: paying, expiring, cancelling and fulfilling. Two such
 * changes can therefore never run at the same time for the same order: the
 * second waits, then sees what the first did. That is what makes "paid" and
 * "stock released" mutually exclusive, and what lets a payment be sure which
 * parts of the order are still wanted.
 *
 * Always take it BEFORE touching the order's ShopOrders or any stock, so every
 * transaction locks in the same sequence: order -> shop orders -> inventory.
 */
export async function lockOrderRow(db: Db, orderId: string): Promise<void> {
  await db.$queryRaw`SELECT "id" FROM "orders" WHERE "id" = ${orderId}::uuid FOR UPDATE`;
}

const STOCK_MISMATCH = (productName: string) =>
  new AppError(
    409,
    `The stock records for "${productName}" do not match this order. Nothing was changed; please contact support.`,
  );

/**
 * Gives back the reserved units of every item (used when a ShopOrder is cancelled).
 * Items whose listing has since been deleted are skipped: there is nothing to give back to.
 */
export async function releaseStockForItems(db: Db, items: StockItem[]): Promise<void> {
  for (const item of inLockOrder(items)) {
    const released = await releaseReservedStock(db, item.inventoryId, item.quantity);
    if (!released) {
      // Throwing inside the transaction undoes the status change as well.
      throw STOCK_MISMATCH(item.productName);
    }
    // Stock came back: if a low-stock alert was showing, allow a new one later.
    await checkLowStockInTransaction(db, item.inventoryId);
  }
}

/** Takes the units of every item out of the shop's stock (used when a ShopOrder ships). */
export async function deductStockForItems(db: Db, items: StockItem[]): Promise<void> {
  for (const item of inLockOrder(items)) {
    const deducted = await deductShippedStock(db, item.inventoryId, item.quantity);
    if (!deducted) {
      throw STOCK_MISMATCH(item.productName);
    }
  }
}

type CancellableShopOrder = { id: string; status: ShopOrderStatus; items: StockItem[] };

export interface CancellationResult {
  /**
   * Set when the cancelled parts had been paid for: the refund that was opened
   * for them. The caller passes it to sendAutomaticRefund() AFTER its
   * transaction has committed. Null for an unpaid cancellation.
   */
  refundId: string | null;
}

/**
 * Cancels ShopOrders of ONE order and gives their stock back, exactly once.
 * This is the only way a ShopOrder is cancelled, whoever asks (farmer, shop or
 * the expiry timer), so one refund rule applies to all of them:
 *
 *   order not paid   stock released, nothing else
 *   order paid       stock released AND a refund opened for the cancelled value
 *
 * Each UPDATE only matches while the ShopOrder is still in the status the
 * caller read. If one of them was changed in the meantime, nothing more is done
 * and null is returned: the caller MUST then throw, so its transaction is
 * rolled back and no ShopOrder stays half-cancelled. Stock is therefore never
 * given back twice, and no refund is opened twice.
 *
 * The caller must hold the order lock (lockOrderRow).
 */
export async function cancelShopOrders(
  db: Db,
  orderId: string,
  shopOrders: CancellableShopOrder[],
  reason: string,
  /** Used to decide who is notified: everyone involved except whoever cancelled. */
  cancelledBy: CancelledBy,
): Promise<CancellationResult | null> {
  for (const shopOrder of shopOrders) {
    const { count } = await db.shopOrder.updateMany({
      where: { id: shopOrder.id, status: shopOrder.status },
      data: {
        status: ShopOrderStatus.CANCELLED,
        cancellationReason: reason,
        cancelledAt: new Date(),
      },
    });
    if (count === 0) {
      return null;
    }
  }

  // All the stock in one pass, so the listings are locked in one sorted sequence.
  await releaseStockForItems(
    db,
    shopOrders.flatMap((shopOrder) => shopOrder.items),
  );
  for (const shopOrder of shopOrders) {
    await notifyShopOrderCancelled(db, shopOrder.id, cancelledBy, reason);
  }

  const refundId = await refundCancelledShopOrders(
    db,
    orderId,
    shopOrders.map((shopOrder) => shopOrder.id),
  );
  return { refundId };
}

// ── Parent order status ──────────────────────────────────────

/**
 * Recalculates an order's status from its ShopOrders and saves it.
 * Call this in the same transaction as any ShopOrder status change,
 * so the two can never be out of step.
 */
export async function syncOrderStatus(db: Db, orderId: string): Promise<void> {
  const shopOrders = await db.shopOrder.findMany({
    where: { orderId },
    select: { status: true },
  });

  await db.order.update({
    where: { id: orderId },
    data: { status: deriveOrderStatus(shopOrders.map((shopOrder) => shopOrder.status)) },
  });
}
