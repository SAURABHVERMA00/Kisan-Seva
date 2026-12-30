import { prisma } from '../../config/prisma';
import { Prisma } from '../../generated/prisma/client';
import { OrderPaymentStatus, PaymentStatus, RefundStatus } from '../../generated/prisma/enums';
import { AppError } from '../../utils/AppError';
import { generateReference } from '../../utils/reference';
import { notifyRefundResult } from '../notifications/notification.events';
import { getAmountDue } from '../orders/order.rules';
import {
  GatewayError,
  getPaymentGateway,
  isPaymentGatewayConfigured,
  type GatewayRefund,
} from './payment.gateway';
import {
  CAPTURED_PAYMENT_STATUSES,
  fromMinorUnits,
  isCaptured,
  lockPaymentRow,
  toMinorUnits,
} from './payment.rules';
import type { CreateRefundInput } from './payment.types';

/**
 * Refunds: giving money from a successful payment back to the farmer.
 *
 * A refund has two halves that cannot share one database transaction:
 *
 *   1. Our record of it (a row in `refunds`, status PENDING).
 *   2. The gateway actually moving the money.
 *
 * We always write (1) first. If the server dies between the two, the row is
 * still there as PENDING and can be sent again; nothing is forgotten. Before
 * sending again we ask the gateway whether it already has a refund carrying our
 * reference, so a lost reply can never turn into a second refund.
 *
 * The amount that has left the payment (`amountRefunded`) only changes when the
 * gateway says the refund is `processed`, either in its direct answer or later
 * through the `refund.processed` webhook.
 *
 * REFUND POLICY (who gets money back, and when):
 *
 *   an UNPAID order (or part) is cancelled   nothing to refund; the stock is released
 *   a PAID part is cancelled before shipping  refunded in full, automatically, to the
 *                                             original payment (refundCancelledShopOrders)
 *   a payment arrives for more than is due    the difference is refunded automatically
 *   a payment arrives for a dead order        refunded in full, automatically
 *   shipped or delivered goods                never refunded here (no returns process yet)
 *
 * A Super Admin can still refund by hand, but only money that belongs to
 * cancelled parts and has not been refunded yet, for example after an automatic
 * refund FAILED at the gateway.
 */

type Db = Prisma.TransactionClient;

/** The idempotency key of the refund the system creates for money it cannot accept. */
export const SURPLUS_REFUND_KEY = 'auto:order-not-payable';

/**
 * The idempotency key of the refund the system creates when a payment turns out
 * to be for more than the order costs (a part was cancelled just before the
 * money was collected). The order IS paid; only the difference goes back.
 */
export const OVERPAID_REFUND_KEY = 'auto:cancelled-before-payment';

/**
 * The refund the system creates when a paid part of an order is cancelled has
 * this prefix followed by the ID of a cancelled ShopOrder. A ShopOrder can be
 * cancelled only once, so the key can never repeat.
 */
const CANCELLATION_REFUND_KEY_PREFIX = 'auto:cancelled:';

/** Refunds recorded from the gateway's dashboard carry a key starting with this. */
const EXTERNAL_REFUND_KEY_PREFIX = 'gateway:';

export const refundSelect = {
  id: true,
  refundReference: true,
  amount: true,
  status: true,
  reason: true,
  failureReason: true,
  createdAt: true,
  processedAt: true,
} satisfies Prisma.RefundSelect;

type RefundRow = Prisma.RefundGetPayload<{ select: typeof refundSelect }>;

/** A refund as the API returns it. Gateway IDs and idempotency keys stay internal. */
export function toRefundView(refund: RefundRow) {
  return {
    id: refund.id,
    refundReference: refund.refundReference,
    amount: refund.amount.toFixed(2),
    status: refund.status,
    reason: refund.reason,
    failureReason: refund.failureReason,
    createdAt: refund.createdAt,
    processedAt: refund.processedAt,
  };
}

/** Money already returned or promised: PENDING and PROCESSED refunds both count. */
async function getCommittedRefundTotal(db: Db, paymentId: string): Promise<Prisma.Decimal> {
  const result = await db.refund.aggregate({
    where: { paymentId, status: { in: [RefundStatus.PENDING, RefundStatus.PROCESSED] } },
    _sum: { amount: true },
  });
  return result._sum.amount ?? new Prisma.Decimal(0);
}

/**
 * Sets a captured payment's status from its refunds:
 *
 *   a refund is still in progress   -> REFUND_PENDING
 *   everything has been returned    -> REFUNDED
 *   part has been returned          -> PARTIALLY_REFUNDED
 *   nothing has been returned       -> SUCCESS
 */
async function refreshPaymentStatus(db: Db, paymentId: string): Promise<void> {
  const payment = await db.payment.findUniqueOrThrow({
    where: { id: paymentId },
    select: { amount: true, amountRefunded: true, paymentStatus: true },
  });
  if (!isCaptured(payment.paymentStatus)) {
    return;
  }
  const pending = await db.refund.count({ where: { paymentId, status: RefundStatus.PENDING } });

  let status: PaymentStatus = PaymentStatus.SUCCESS;
  if (pending > 0) status = PaymentStatus.REFUND_PENDING;
  else if (payment.amountRefunded.gte(payment.amount)) status = PaymentStatus.REFUNDED;
  else if (payment.amountRefunded.gt(0)) status = PaymentStatus.PARTIALLY_REFUNDED;

  await db.payment.update({ where: { id: paymentId }, data: { paymentStatus: status } });
}

/**
 * Creates a PENDING refund inside the caller's transaction and marks the payment
 * REFUND_PENDING. The caller must hold a lock that stops two refunds being worked
 * out for this payment at once, and must call submitRefund() after committing.
 */
export async function createPendingRefund(
  db: Db,
  input: {
    paymentId: string;
    amount: Prisma.Decimal;
    reason: string;
    idempotencyKey: string;
    requestedById: string | null;
  },
): Promise<{ id: string }> {
  const refund = await db.refund.create({
    data: { ...input, refundReference: generateReference('RFD') },
    select: { id: true },
  });
  await db.payment.update({
    where: { id: input.paymentId },
    data: { paymentStatus: PaymentStatus.REFUND_PENDING },
  });
  return refund;
}

/**
 * Records what the gateway says about one refund. Safe to call any number of
 * times with the same news: a refund already PROCESSED is left alone, so the
 * refunded amount is added exactly once.
 */
async function applyGatewayRefund(
  refundId: string,
  gatewayRefund: Pick<GatewayRefund, 'id' | 'status' | 'amountMinor'>,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const { paymentId } = await tx.refund.findUniqueOrThrow({
      where: { id: refundId },
      select: { paymentId: true },
    });
    await lockPaymentRow(tx, paymentId);

    // Read again now that we hold the lock.
    const refund = await tx.refund.findUniqueOrThrow({
      where: { id: refundId },
      select: { status: true, amount: true },
    });
    if (refund.status === RefundStatus.PROCESSED) {
      return;
    }

    // Never book money on trust. The gateway's refund must be for exactly our
    // amount, and it must fit into what is left of the captured payment.
    // Neither check can fail in normal operation; if one does, the books and
    // the gateway disagree and a person has to look. The refund is marked
    // FAILED (which alerts the Super Admins) and no amount is recorded.
    const payment = await tx.payment.findUniqueOrThrow({
      where: { id: paymentId },
      select: { amount: true, amountRefunded: true },
    });
    const amountMismatch = gatewayRefund.amountMinor !== toMinorUnits(refund.amount);
    const exceedsPayment =
      gatewayRefund.status === 'processed' &&
      payment.amountRefunded.add(refund.amount).gt(payment.amount);
    if (amountMismatch || exceedsPayment) {
      console.error(
        `[payments] Refund ${refundId} needs manual review: ` +
          (amountMismatch
            ? `the gateway reports ${gatewayRefund.amountMinor} minor units, we recorded ${toMinorUnits(refund.amount)}`
            : 'it would refund more than the payment collected'),
      );
      const { count } = await tx.refund.updateMany({
        where: { id: refundId, status: RefundStatus.PENDING },
        data: {
          status: RefundStatus.FAILED,
          failureReason: amountMismatch
            ? 'The payment gateway reports a different amount for this refund. Check it in the gateway dashboard.'
            : 'This refund would return more than the payment collected. Check it in the gateway dashboard.',
        },
      });
      if (count > 0) {
        await notifyRefundResult(tx, refundId, 'failed');
      }
      await refreshPaymentStatus(tx, paymentId);
      return;
    }

    if (gatewayRefund.status === 'processed') {
      await tx.refund.update({
        where: { id: refundId },
        data: {
          status: RefundStatus.PROCESSED,
          gatewayRefundId: gatewayRefund.id,
          failureReason: null,
          processedAt: new Date(),
        },
      });
      await tx.payment.update({
        where: { id: paymentId },
        data: { amountRefunded: { increment: refund.amount } },
      });
      await notifyRefundResult(tx, refundId, 'processed');
    } else if (gatewayRefund.status === 'failed') {
      await tx.refund.update({
        where: { id: refundId },
        data: {
          status: RefundStatus.FAILED,
          gatewayRefundId: gatewayRefund.id,
          failureReason: 'The payment gateway could not complete this refund',
        },
      });
      await notifyRefundResult(tx, refundId, 'failed');
    } else {
      // Accepted by the gateway but not finished: remember its ID and keep waiting.
      await tx.refund.update({
        where: { id: refundId },
        data: { gatewayRefundId: gatewayRefund.id },
      });
    }

    await refreshPaymentStatus(tx, paymentId);
  });
}

async function markRefundFailed(refundId: string, failureReason: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const { paymentId } = await tx.refund.findUniqueOrThrow({
      where: { id: refundId },
      select: { paymentId: true },
    });
    await lockPaymentRow(tx, paymentId);
    const { count } = await tx.refund.updateMany({
      where: { id: refundId, status: RefundStatus.PENDING },
      data: { status: RefundStatus.FAILED, failureReason },
    });
    if (count > 0) {
      await notifyRefundResult(tx, refundId, 'failed');
    }
    await refreshPaymentStatus(tx, paymentId);
  });
}

/** How long one refund may hold its row lock while the gateway is being asked. */
const SUBMIT_TIMEOUT_MS = 30_000;

type SubmitStep =
  | { kind: 'nothing-to-do' }
  | { kind: 'rejected'; reason: string }
  | { kind: 'answered'; gatewayRefund: GatewayRefund };

/**
 * Sends a PENDING refund to the gateway and records the answer.
 *
 *   gateway accepts          the refund gets its gateway ID (and PROCESSED, if instant)
 *   gateway says no          the refund becomes FAILED
 *   gateway cannot be reached  the refund STAYS PENDING and the error is thrown,
 *                              so the caller can report it; calling again is safe
 *
 * ONE SENDER AT A TIME. "Ask the gateway whether it has this refund, and create
 * it if not" is two steps. If two requests ran them at the same moment (an admin
 * clicking retry twice, or a retry racing the background timer), both could see
 * "not there" and both create it: the farmer would be refunded twice. So the
 * refund's row is locked for the length of the conversation with the gateway.
 * A second caller does not wait: it finds the row locked (SKIP LOCKED), knows
 * someone is already sending this refund, and leaves.
 *
 * Cost: one database connection is held while the gateway answers (normally
 * well under a second, at most SUBMIT_TIMEOUT_MS).
 */
export async function submitRefund(refundId: string): Promise<void> {
  const gateway = getPaymentGateway();

  const step = await prisma.$transaction(
    async (tx): Promise<SubmitStep> => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "refunds" WHERE "id" = ${refundId}::uuid FOR UPDATE SKIP LOCKED`;
      if (locked.length === 0) {
        return { kind: 'nothing-to-do' };
      }

      const refund = await tx.refund.findUniqueOrThrow({
        where: { id: refundId },
        select: {
          status: true,
          amount: true,
          refundReference: true,
          gatewayRefundId: true,
          payment: { select: { gatewayPaymentId: true } },
        },
      });
      if (refund.status !== RefundStatus.PENDING) {
        return { kind: 'nothing-to-do' };
      }
      const { gatewayPaymentId } = refund.payment;
      if (!gatewayPaymentId) {
        return { kind: 'rejected', reason: 'This payment has no gateway payment to refund' };
      }

      try {
        // Did an earlier attempt reach the gateway although we never saw the reply?
        const existing = (await gateway.listRefunds(gatewayPaymentId)).find(
          (candidate) =>
            candidate.id === refund.gatewayRefundId ||
            candidate.reference === refund.refundReference,
        );
        if (existing) {
          return { kind: 'answered', gatewayRefund: existing };
        }
        // The gateway already gave us an ID for this refund, so it exists there
        // even if this listing did not show it. Never create it a second time;
        // its result arrives by webhook or on a later look.
        if (refund.gatewayRefundId) {
          return { kind: 'nothing-to-do' };
        }
        const created = await gateway.createRefund(gatewayPaymentId, {
          amountMinor: toMinorUnits(refund.amount),
          reference: refund.refundReference,
        });
        return { kind: 'answered', gatewayRefund: created };
      } catch (err) {
        if (err instanceof GatewayError && err.rejected) {
          return { kind: 'rejected', reason: err.message };
        }
        throw err;
      }
    },
    { timeout: SUBMIT_TIMEOUT_MS, maxWait: 10_000 },
  );

  // Recorded after the lock is released: these take the payment lock and update
  // the refund row themselves. Both are safe to repeat, so it does not matter
  // if another sender gets in between and reports the same answer.
  if (step.kind === 'rejected') {
    await markRefundFailed(refundId, step.reason);
  } else if (step.kind === 'answered') {
    await applyGatewayRefund(refundId, step.gatewayRefund);
  }
}

/**
 * Sends a refund the system created by itself, after the transaction that
 * created it has committed. Never throws: the refund is on record as PENDING
 * whatever happens here, and retryPendingRefunds() sends it again later.
 */
export async function sendAutomaticRefund(refundId: string): Promise<void> {
  try {
    await submitRefund(refundId);
  } catch (err) {
    console.error(
      `[payments] Automatic refund ${refundId} is recorded but was not sent; it will be retried:`,
      err instanceof Error ? err.message : err,
    );
  }
}

/** One refund as the API shows it. */
export async function getRefundView(refundId: string) {
  const refund = await prisma.refund.findUniqueOrThrow({
    where: { id: refundId },
    select: refundSelect,
  });
  return toRefundView(refund);
}

// ── Started by a cancellation ────────────────────────────────

/**
 * Part of an order has just been cancelled. If the farmer had already paid for
 * it, this opens a refund for the value of the cancelled parts and returns its
 * ID; the caller sends it with sendAutomaticRefund() AFTER committing. Returns
 * null when there is nothing to give back (the order was never paid).
 *
 * Call it inside the cancelling transaction, after the ShopOrders are marked
 * CANCELLED, while holding the order lock. Because the refund row is written in
 * that same transaction, "cancelled" and "refund on record" happen together or
 * not at all.
 *
 * The amount is checked against the money actually held: never more than the
 * payment collected, minus refunds already made or in progress, minus the parts
 * of the order that are still going to be delivered.
 */
export async function refundCancelledShopOrders(
  db: Db,
  orderId: string,
  cancelledShopOrderIds: string[],
): Promise<string | null> {
  const firstId = [...cancelledShopOrderIds].sort()[0];
  if (firstId === undefined) {
    return null;
  }

  const order = await db.order.findUniqueOrThrow({
    where: { id: orderId },
    select: {
      paymentStatus: true,
      shopOrders: { select: { id: true, status: true, subtotal: true } },
    },
  });
  if (order.paymentStatus !== OrderPaymentStatus.PAID) {
    return null;
  }

  // The payment that paid for the order. Other captured payments of the same
  // order are "surplus" (late or duplicate) and are already being returned in full.
  const payment = await db.payment.findFirst({
    where: {
      orderId,
      paymentStatus: { in: CAPTURED_PAYMENT_STATUSES },
      refunds: { none: { idempotencyKey: SURPLUS_REFUND_KEY } },
    },
    orderBy: { paidAt: 'asc' },
    select: { id: true, amount: true },
  });
  if (!payment) {
    // A PAID order always has one. Do not block the cancellation over it.
    console.error(`[payments] Paid order ${orderId} has no payment to refund a cancellation from`);
    return null;
  }

  // Lock order: order row (held by the caller) -> payment row.
  await lockPaymentRow(db, payment.id);

  const cancelledNow = order.shopOrders
    .filter((shopOrder) => cancelledShopOrderIds.includes(shopOrder.id))
    .reduce((sum, shopOrder) => sum.add(shopOrder.subtotal), new Prisma.Decimal(0));
  const committed = await getCommittedRefundTotal(db, payment.id);
  const refundable = payment.amount.sub(committed).sub(getAmountDue(order.shopOrders));
  const amount = Prisma.Decimal.min(cancelledNow, refundable);
  if (amount.lte(0)) {
    return null;
  }

  const refund = await createPendingRefund(db, {
    paymentId: payment.id,
    amount,
    reason: 'A paid part of the order was cancelled before it was shipped',
    idempotencyKey: `${CANCELLATION_REFUND_KEY_PREFIX}${firstId}`,
    requestedById: null,
  });
  return refund.id;
}

// ── Asked for by a Super Admin ───────────────────────────────

/**
 * Refunds part or all of a successful payment.
 *
 * Checks, all made while holding a lock on the payment row so that two requests
 * cannot both spend the same refundable amount:
 *
 *   - the payment was really captured;
 *   - the amount fits into what is left of the payment (captured minus refunds
 *     already processed or in progress);
 *   - the amount fits into what was paid for the CANCELLED parts of the order:
 *     the payment, minus the parts still going to be delivered, minus refunds
 *     already made. Goods that are still coming cannot be refunded here.
 *
 * Sending the same `idempotencyKey` again returns the first refund. If that
 * refund never reached the gateway, it is sent again.
 */
export async function requestRefund(adminId: string, paymentId: string, input: CreateRefundInput) {
  const outcome = await prisma.$transaction(async (tx) => {
    await lockPaymentRow(tx, paymentId);

    const payment = await tx.payment.findUnique({
      where: { id: paymentId },
      select: {
        id: true,
        amount: true,
        paymentStatus: true,
        refunds: { select: { id: true, idempotencyKey: true, amount: true } },
        order: {
          select: {
            shopOrders: { select: { status: true, subtotal: true } },
          },
        },
      },
    });
    if (!payment) {
      throw new AppError(404, 'Payment not found');
    }

    const repeated = payment.refunds.find((r) => r.idempotencyKey === input.idempotencyKey);
    if (repeated) {
      if (input.amount && !repeated.amount.equals(input.amount)) {
        throw new AppError(
          409,
          'This idempotencyKey was already used for a refund of a different amount',
        );
      }
      return { refundId: repeated.id, created: false };
    }

    if (!isCaptured(payment.paymentStatus)) {
      throw new AppError(409, 'Only a successful payment can be refunded');
    }

    // Limit 1: what is left of this payment.
    const committed = await getCommittedRefundTotal(tx, payment.id);
    const leftOfPayment = payment.amount.sub(committed);

    // Limit 2: the payment must keep covering the parts of the order that are
    // not cancelled. So what can go back is what was paid, minus those parts,
    // minus what was already given back. (For a payment of the
    // full order total this is exactly "the value of the cancelled parts".)
    // A "surplus" payment (the system already tried to return it because the
    // order could not accept it) bought nothing, so it is refundable in full
    // and this limit does not apply.
    const isSurplus = payment.refunds.some((r) => r.idempotencyKey === SURPLUS_REFUND_KEY);
    let refundable = leftOfPayment;
    if (!isSurplus) {
      const notCancelled = getAmountDue(payment.order.shopOrders);
      refundable = leftOfPayment.sub(notCancelled);
    }

    const amount = input.amount ? new Prisma.Decimal(input.amount) : refundable;
    if (refundable.lte(0)) {
      throw new AppError(
        409,
        isSurplus || leftOfPayment.lte(0)
          ? 'This payment has already been refunded in full'
          : 'Nothing can be refunded: no part of this order is cancelled, or the cancelled parts have already been refunded',
      );
    }
    if (amount.gt(refundable)) {
      throw new AppError(409, `At most ${refundable.toFixed(2)} can be refunded for this payment`);
    }

    const refund = await createPendingRefund(tx, {
      paymentId: payment.id,
      amount,
      reason: input.reason,
      idempotencyKey: input.idempotencyKey,
      requestedById: adminId,
    });
    return { refundId: refund.id, created: true };
  });

  try {
    await submitRefund(outcome.refundId);
  } catch (err) {
    if (err instanceof GatewayError) {
      throw new AppError(
        502,
        'The refund was recorded, but the payment gateway could not be reached. ' +
          'Send the same request again (with the same idempotencyKey) to retry.',
      );
    }
    throw err;
  }

  return { refund: await getRefundView(outcome.refundId), created: outcome.created };
}

// ── Unfinished refunds ───────────────────────────────────────

/** A PENDING refund is left alone this long before it is looked at again. */
const RETRY_AFTER_MS = 2 * 60_000;

/**
 * Follows up refunds that are still PENDING: the gateway could not be reached
 * when they were first sent, or its `refund.processed` webhook never arrived.
 * Without this, an automatic refund that failed to send would wait for ever.
 *
 * Each one goes through submitRefund() again, which first asks the gateway
 * whether it already has a refund with our reference, so nothing is paid twice.
 * Refunds issued in the gateway's dashboard are skipped: they were never ours
 * to send. Called by the payment timer and by `npm run payments:expire`.
 * Never throws. Returns how many refunds were looked at.
 */
export async function retryPendingRefunds(limit = 20): Promise<number> {
  if (!isPaymentGatewayConfigured()) {
    return 0;
  }
  const cutoff = new Date(Date.now() - RETRY_AFTER_MS);
  const waiting = await prisma.refund.findMany({
    where: {
      status: RefundStatus.PENDING,
      updatedAt: { lt: cutoff },
      NOT: { idempotencyKey: { startsWith: EXTERNAL_REFUND_KEY_PREFIX } },
    },
    select: { id: true, refundReference: true },
    orderBy: { updatedAt: 'asc' },
    take: limit,
  });

  let attempted = 0;
  for (const refund of waiting) {
    // Claim it by moving its timestamp, so two servers (or the timer and the
    // script) running at once do not both send the same refund.
    const { count } = await prisma.refund.updateMany({
      where: { id: refund.id, status: RefundStatus.PENDING, updatedAt: { lt: cutoff } },
      data: { updatedAt: new Date() },
    });
    if (count === 0) continue;

    attempted += 1;
    try {
      await submitRefund(refund.id);
    } catch (err) {
      console.error(
        `[payments] Refund ${refund.refundReference} is still pending; will retry:`,
        err instanceof Error ? err.message : err,
      );
    }
  }
  return attempted;
}

// ── Reported by the gateway (webhook) ────────────────────────

/**
 * Handles `refund.processed` / `refund.failed`. The news is matched to our row
 * by the gateway's refund ID or by our own reference. A refund we have never
 * heard of (someone issued it in the gateway's dashboard) is recorded too, so
 * the refundable amount stays correct.
 *
 * Returns false when the refund is for a payment that is not ours.
 */
export async function recordGatewayRefund(gatewayRefund: GatewayRefund): Promise<boolean> {
  let refund = await prisma.refund.findFirst({
    where: {
      OR: [
        { gatewayRefundId: gatewayRefund.id },
        ...(gatewayRefund.reference ? [{ refundReference: gatewayRefund.reference }] : []),
      ],
    },
    select: { id: true },
  });

  if (!refund) {
    const payment = await prisma.payment.findUnique({
      where: { gatewayPaymentId: gatewayRefund.paymentId },
      select: { id: true },
    });
    if (!payment || gatewayRefund.amountMinor <= 0) {
      return false;
    }
    const externalKey = `${EXTERNAL_REFUND_KEY_PREFIX}${gatewayRefund.id}`;
    try {
      refund = await prisma.$transaction(async (tx) => {
        await lockPaymentRow(tx, payment.id);
        return createPendingRefund(tx, {
          paymentId: payment.id,
          amount: fromMinorUnits(gatewayRefund.amountMinor),
          reason: 'Refund issued directly in the payment gateway dashboard',
          idempotencyKey: externalKey,
          requestedById: null,
        });
      });
    } catch (err) {
      // The same event arrived twice at once: the other request created the row.
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) {
        throw err;
      }
      refund = await prisma.refund.findUniqueOrThrow({
        where: { paymentId_idempotencyKey: { paymentId: payment.id, idempotencyKey: externalKey } },
        select: { id: true },
      });
    }
  }

  await applyGatewayRefund(refund.id, gatewayRefund);
  return true;
}
