import { prisma } from '../../config/prisma';
import { Prisma } from '../../generated/prisma/client';
import { PaymentStatus, RefundStatus, ShopOrderStatus } from '../../generated/prisma/enums';
import { AppError } from '../../utils/AppError';
import { generateReference } from '../../utils/reference';
import { notifyRefundResult } from '../notifications/notification.events';
import { GatewayError, getPaymentGateway, type GatewayRefund } from './payment.gateway';
import { fromMinorUnits, isCaptured, lockPaymentRow, toMinorUnits } from './payment.rules';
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
 */

type Db = Prisma.TransactionClient;

/** The idempotency key of the refund the system creates for money it cannot accept. */
export const SURPLUS_REFUND_KEY = 'auto:order-not-payable';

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
  gatewayRefund: Pick<GatewayRefund, 'id' | 'status'>,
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

/**
 * Sends a PENDING refund to the gateway and records the answer.
 *
 *   gateway accepts          the refund gets its gateway ID (and PROCESSED, if instant)
 *   gateway says no          the refund becomes FAILED
 *   gateway cannot be reached  the refund STAYS PENDING and the error is thrown,
 *                              so the caller can report it; calling again is safe
 */
export async function submitRefund(refundId: string): Promise<void> {
  const gateway = getPaymentGateway();

  const refund = await prisma.refund.findUniqueOrThrow({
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
    return;
  }
  const { gatewayPaymentId } = refund.payment;
  if (!gatewayPaymentId) {
    await markRefundFailed(refundId, 'This payment has no gateway payment to refund');
    return;
  }

  let gatewayRefund: GatewayRefund;
  try {
    // Did an earlier attempt reach the gateway although we never saw the reply?
    const existing = (await gateway.listRefunds(gatewayPaymentId)).find(
      (candidate) =>
        candidate.id === refund.gatewayRefundId || candidate.reference === refund.refundReference,
    );
    gatewayRefund =
      existing ??
      (await gateway.createRefund(gatewayPaymentId, {
        amountMinor: toMinorUnits(refund.amount),
        reference: refund.refundReference,
      }));
  } catch (err) {
    if (err instanceof GatewayError && err.rejected) {
      await markRefundFailed(refundId, err.message);
      return;
    }
    throw err;
  }

  await applyGatewayRefund(refundId, gatewayRefund);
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
 *   - the amount fits into the value of the CANCELLED parts of the order. Goods
 *     that are still going to be delivered cannot be refunded here.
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

    // Limit 2: what the order's cancelled parts are worth, minus what was already
    // given back. A "surplus" payment (the system already tried to return it
    // because the order could not accept it) bought nothing, so it is refundable
    // in full and this limit does not apply.
    const isSurplus = payment.refunds.some((r) => r.idempotencyKey === SURPLUS_REFUND_KEY);
    let refundable = leftOfPayment;
    if (!isSurplus) {
      const cancelledValue = payment.order.shopOrders
        .filter((shopOrder) => shopOrder.status === ShopOrderStatus.CANCELLED)
        .reduce((sum, shopOrder) => sum.add(shopOrder.subtotal), new Prisma.Decimal(0));
      refundable = Prisma.Decimal.min(leftOfPayment, cancelledValue.sub(committed));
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

  const refund = await prisma.refund.findUniqueOrThrow({
    where: { id: outcome.refundId },
    select: refundSelect,
  });
  return { refund: toRefundView(refund), created: outcome.created };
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
    const externalKey = `gateway:${gatewayRefund.id}`;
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
