import { Prisma } from '../../generated/prisma/client';
import { ShopOrderStatus } from '../../generated/prisma/enums';
import { AppError } from '../../utils/AppError';
import { deductShippedStock, releaseReservedStock } from '../inventory/inventory.stock';
import {
  checkLowStockInTransaction,
  notifyShopOrderCancelled,
  type CancelledBy,
} from '../notifications/notification.events';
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
  for (const item of items) {
    if (!item.inventoryId) continue;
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
  for (const item of items) {
    if (!item.inventoryId) continue;
    const deducted = await deductShippedStock(db, item.inventoryId, item.quantity);
    if (!deducted) {
      throw STOCK_MISMATCH(item.productName);
    }
  }
}

/**
 * Cancels one ShopOrder and gives its stock back, exactly once.
 *
 * The UPDATE only matches while the ShopOrder is still in the status we expect.
 * If two cancellations arrive together, the second one matches nothing and
 * returns false, so stock can never be given back twice.
 */
export async function cancelShopOrder(
  db: Db,
  shopOrder: { id: string; status: ShopOrderStatus; items: StockItem[] },
  reason: string,
  /** Used to decide who is notified: everyone involved except whoever cancelled. */
  cancelledBy: CancelledBy,
): Promise<boolean> {
  const { count } = await db.shopOrder.updateMany({
    where: { id: shopOrder.id, status: shopOrder.status },
    data: {
      status: ShopOrderStatus.CANCELLED,
      cancellationReason: reason,
      cancelledAt: new Date(),
    },
  });
  if (count === 0) {
    return false;
  }

  await releaseStockForItems(db, shopOrder.items);
  await notifyShopOrderCancelled(db, shopOrder.id, cancelledBy, reason);
  return true;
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
