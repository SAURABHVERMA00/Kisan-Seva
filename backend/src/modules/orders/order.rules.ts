import { env } from '../../config/env';
import { Prisma } from '../../generated/prisma/client';
import { OrderPaymentStatus, OrderStatus, ShopOrderStatus } from '../../generated/prisma/enums';

/**
 * The rules about order statuses, kept in one place so the farmer-facing and
 * shop-facing services cannot disagree.
 *
 * A ShopOrder moves through these statuses:
 *
 *   PLACED ─► CONFIRMED ─► PROCESSING ─► READY_FOR_DISPATCH ─► SHIPPED ─► DELIVERED
 *      │           │            │                 │
 *      └───────────┴────────────┴─────────────────┴──► CANCELLED
 */

/** Which statuses a shop may move a ShopOrder to, from each status. */
export const SHOP_ORDER_TRANSITIONS: Record<ShopOrderStatus, ShopOrderStatus[]> = {
  [ShopOrderStatus.PLACED]: [ShopOrderStatus.CONFIRMED, ShopOrderStatus.CANCELLED],
  [ShopOrderStatus.CONFIRMED]: [ShopOrderStatus.PROCESSING, ShopOrderStatus.CANCELLED],
  [ShopOrderStatus.PROCESSING]: [ShopOrderStatus.READY_FOR_DISPATCH, ShopOrderStatus.CANCELLED],
  [ShopOrderStatus.READY_FOR_DISPATCH]: [ShopOrderStatus.SHIPPED, ShopOrderStatus.CANCELLED],
  // Once goods are on the way they can only be delivered.
  [ShopOrderStatus.SHIPPED]: [ShopOrderStatus.DELIVERED],
  // Final statuses: nothing comes after them.
  [ShopOrderStatus.DELIVERED]: [],
  [ShopOrderStatus.CANCELLED]: [],
};

/**
 * Statuses in which a ShopOrder can still be cancelled, by the farmer or by the shop:
 * everything before the goods are shipped. In all of them the units are still
 * reserved in the shop's inventory, so cancelling gives them back.
 */
export const CANCELLABLE_STATUSES: ShopOrderStatus[] = [
  ShopOrderStatus.PLACED,
  ShopOrderStatus.CONFIRMED,
  ShopOrderStatus.PROCESSING,
  ShopOrderStatus.READY_FOR_DISPATCH,
];

export function canTransition(from: ShopOrderStatus, to: ShopOrderStatus): boolean {
  return SHOP_ORDER_TRANSITIONS[from].includes(to);
}

/**
 * Works out the status of a whole order from the statuses of its ShopOrders.
 *
 * While an order is still in progress, cancelled ShopOrders are ignored: the
 * status describes the parts that are still coming (the order view also says
 * how many parts were cancelled). Once it is finished, the status says whether
 * the farmer got everything:
 *
 *   all cancelled                      -> CANCELLED
 *   all delivered                      -> DELIVERED
 *   the rest delivered, some cancelled -> PARTIALLY_COMPLETED (never DELIVERED)
 *   all shipped or delivered           -> SHIPPED
 *   all still just placed              -> PENDING
 *   all confirmed                      -> CONFIRMED
 *   anything else (work in progress,
 *   or shops at different stages)      -> PROCESSING
 */
export function deriveOrderStatus(shopOrderStatuses: ShopOrderStatus[]): OrderStatus {
  const active = shopOrderStatuses.filter((status) => status !== ShopOrderStatus.CANCELLED);

  if (active.length === 0) {
    return OrderStatus.CANCELLED;
  }

  const all = (...allowed: ShopOrderStatus[]) => active.every((s) => allowed.includes(s));

  if (all(ShopOrderStatus.DELIVERED)) {
    const someCancelled = active.length < shopOrderStatuses.length;
    return someCancelled ? OrderStatus.PARTIALLY_COMPLETED : OrderStatus.DELIVERED;
  }
  if (all(ShopOrderStatus.SHIPPED, ShopOrderStatus.DELIVERED)) return OrderStatus.SHIPPED;
  if (all(ShopOrderStatus.PLACED)) return OrderStatus.PENDING;
  if (all(ShopOrderStatus.CONFIRMED)) return OrderStatus.CONFIRMED;
  return OrderStatus.PROCESSING;
}

// ── Payment ──────────────────────────────────────────────────

/**
 * The moment until which an order can be paid: PAYMENT_WINDOW_MINUTES after
 * checkout. Past it, no new payment can be started and the order is expired
 * (see payments/payment.expiry.ts), which releases its reserved stock.
 */
export function getPaymentDeadline(orderCreatedAt: Date): Date {
  return new Date(orderCreatedAt.getTime() + env.PAYMENT_WINDOW_MINUTES * 60_000);
}

/**
 * Can money still be accepted for this order? Only while it is unpaid and not
 * cancelled. A PAID order must not be paid twice; an EXPIRED or CANCELLED one
 * has already given its stock back.
 */
export function isOrderPayable(order: {
  status: OrderStatus;
  paymentStatus: OrderPaymentStatus;
}): boolean {
  return (
    order.paymentStatus === OrderPaymentStatus.UNPAID && order.status !== OrderStatus.CANCELLED
  );
}

/**
 * What the farmer has to pay for an order: the subtotals of the parts that are
 * NOT cancelled. `Order.totalAmount` stays what it was at checkout; if a shop
 * cancels its part before the farmer pays, that part must not be charged.
 * Every amount sent to the payment gateway comes from this function.
 */
export function getAmountDue(
  shopOrders: { status: ShopOrderStatus; subtotal: Prisma.Decimal }[],
): Prisma.Decimal {
  return shopOrders
    .filter((shopOrder) => shopOrder.status !== ShopOrderStatus.CANCELLED)
    .reduce((sum, shopOrder) => sum.add(shopOrder.subtotal), new Prisma.Decimal(0));
}
