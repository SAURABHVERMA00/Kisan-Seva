import { Prisma } from '../../generated/prisma/client';
import { PaymentStatus } from '../../generated/prisma/enums';

/**
 * Small rules and helpers shared by every file in the payments module.
 *
 * Three different statuses are involved in a paid order. Keep them apart:
 *
 *   Payment.paymentStatus   one ATTEMPT to pay        CREATED, SUCCESS, FAILED...
 *   Order.paymentStatus     is the ORDER paid for?    UNPAID, PAID, EXPIRED
 *   ShopOrder.status        has the SHOP delivered?   PLACED ... DELIVERED
 *
 * Paying changes only the first two. It never ships or delivers anything.
 */

type Db = Prisma.TransactionClient;

/** Attempts that are still waiting for the farmer or the bank. */
export const OPEN_PAYMENT_STATUSES: PaymentStatus[] = [
  PaymentStatus.CREATED,
  PaymentStatus.PENDING,
];

/** Attempts for which the money was really collected (whatever happened to it afterwards). */
export const CAPTURED_PAYMENT_STATUSES: PaymentStatus[] = [
  PaymentStatus.SUCCESS,
  PaymentStatus.REFUND_PENDING,
  PaymentStatus.PARTIALLY_REFUNDED,
  PaymentStatus.REFUNDED,
];

export function isCaptured(status: PaymentStatus): boolean {
  return CAPTURED_PAYMENT_STATUSES.includes(status);
}

/** Rupees as stored (Decimal "270.50") to paise as gateways want them (27050). */
export function toMinorUnits(amount: Prisma.Decimal): number {
  return amount.mul(100).toNumber();
}

/** Paise from the gateway (27050) back to rupees (Decimal "270.50"). */
export function fromMinorUnits(amountMinor: number): Prisma.Decimal {
  return new Prisma.Decimal(amountMinor).div(100);
}

/**
 * Locks one payment row until the current transaction ends; used while working
 * out refunds, so two requests cannot both spend the same refundable amount.
 * (The matching lock for an order is lockOrderRow in orders/order.shared.ts.)
 */
export async function lockPaymentRow(db: Db, paymentId: string): Promise<void> {
  await db.$queryRaw`SELECT "id" FROM "payments" WHERE "id" = ${paymentId}::uuid FOR UPDATE`;
}

/** Keeps text that came from outside short enough to store and show. */
export function shorten(text: string, max = 255): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1)}…`;
}
