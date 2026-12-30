import { prisma } from '../../config/prisma';
import { OrderPaymentStatus, PaymentStatus } from '../../generated/prisma/enums';
import { AppError } from '../../utils/AppError';
import { notifyPaymentFailed, notifyPaymentSucceeded } from '../notifications/notification.events';
import { getAmountDue, isOrderPayable } from '../orders/order.rules';
import { lockOrderRow } from '../orders/order.shared';
import { getPaymentGateway, type GatewayPayment } from './payment.gateway';
import {
  createPendingRefund,
  OVERPAID_REFUND_KEY,
  sendAutomaticRefund,
  SURPLUS_REFUND_KEY,
} from './payment.refund';
import { isCaptured, shorten, toMinorUnits } from './payment.rules';

/**
 * The one place where a payment is accepted.
 *
 * Both the farmer's browser (POST /payments/verify) and Razorpay's webhook end
 * up in reconcileGatewayPayment(). Neither is believed on its own word: the
 * function asks the gateway's API what really happened to the payment, checks
 * it against our own record, and only then changes anything. Because both
 * routes share this code and it is safe to repeat, it does not matter which
 * arrives first, or whether either arrives twice.
 */

export type ReconcileOutcome =
  /** The money is collected and the order is marked paid. */
  | 'PAID'
  /** The gateway has no final answer yet. */
  | 'PENDING'
  /** The attempt failed. The farmer may try again while the order is payable. */
  | 'FAILED'
  /** The order could not accept money any more, so an authorised payment was not collected. */
  | 'NOT_COLLECTED'
  /** Money was collected for an order that could not accept it; it is being refunded. */
  | 'REFUND_STARTED';

const NOT_COLLECTED_REASON =
  'The order was no longer payable, so this payment was not collected. ' +
  'Any amount held by your bank will be released by the bank.';

/**
 * Records a failed attempt. Never downgrades a payment whose money was captured.
 * The row is kept as history; a retry by the farmer starts a new attempt.
 */
export async function recordFailedAttempt(
  paymentId: string,
  gatewayPaymentId: string | null,
  reason: string | null,
): Promise<void> {
  const { count } = await prisma.payment.updateMany({
    where: {
      id: paymentId,
      paymentStatus: { in: [PaymentStatus.CREATED, PaymentStatus.PENDING, PaymentStatus.FAILED] },
    },
    data: {
      paymentStatus: PaymentStatus.FAILED,
      ...(gatewayPaymentId ? { gatewayPaymentId } : {}),
      failureReason: shorten(reason ?? 'The payment could not be completed'),
    },
  });

  // Only reached with what the gateway reported (its API or a verified webhook).
  if (count > 0) {
    await notifyPaymentFailed(paymentId, gatewayPaymentId);
  }
}

/**
 * Brings one of our payment rows in line with what the gateway says about
 * `gatewayPaymentId`.
 */
export async function reconcileGatewayPayment(
  paymentId: string,
  gatewayPaymentId: string,
): Promise<ReconcileOutcome> {
  const gateway = getPaymentGateway();

  const local = await prisma.payment.findUniqueOrThrow({
    where: { id: paymentId },
    select: {
      id: true,
      orderId: true,
      amount: true,
      currency: true,
      paymentStatus: true,
      gatewayOrderId: true,
      gatewayPaymentId: true,
      refunds: { select: { idempotencyKey: true } },
    },
  });

  // Already settled (a repeated verify, or verify and webhook both reporting):
  // answer the same as the first time, without touching anything.
  if (isCaptured(local.paymentStatus)) {
    if (local.gatewayPaymentId !== gatewayPaymentId) {
      throw new AppError(409, 'A different payment has already been recorded for this attempt');
    }
    return local.refunds.some((refund) => refund.idempotencyKey === SURPLUS_REFUND_KEY)
      ? 'REFUND_STARTED'
      : 'PAID';
  }

  // 1. Ask the gateway. This is the trusted source, not the request we received.
  let gatewayPayment: GatewayPayment = await gateway.fetchPayment(gatewayPaymentId);

  // 2. It must be a payment for THIS attempt, for exactly the amount we asked for.
  if (!local.gatewayOrderId || gatewayPayment.orderId !== local.gatewayOrderId) {
    throw new AppError(400, 'This payment does not belong to this order');
  }
  if (
    gatewayPayment.amountMinor !== toMinorUnits(local.amount) ||
    gatewayPayment.currency !== local.currency
  ) {
    console.error(
      `[payments] Amount or currency mismatch on payment ${local.id}: the gateway reports ` +
        `${gatewayPayment.amountMinor} ${gatewayPayment.currency}`,
    );
    throw new AppError(409, 'The amount paid does not match the amount due for this order');
  }

  // 3. Authorised means the bank has set the money aside but we have not taken it.
  //    Take it only if the order can still be paid for. If not, leave it: the
  //    gateway hands uncollected money back, which is cleaner than a refund.
  if (gatewayPayment.status === 'authorized') {
    const order = await prisma.order.findUniqueOrThrow({
      where: { id: local.orderId },
      select: { status: true, paymentStatus: true },
    });
    if (!isOrderPayable(order)) {
      await recordFailedAttempt(local.id, gatewayPayment.id, NOT_COLLECTED_REASON);
      return 'NOT_COLLECTED';
    }
    gatewayPayment = await gateway.capturePayment(
      gatewayPayment.id,
      toMinorUnits(local.amount),
      local.currency,
    );
  }

  if (gatewayPayment.status === 'failed') {
    await recordFailedAttempt(local.id, gatewayPayment.id, gatewayPayment.failureReason);
    return 'FAILED';
  }
  if (gatewayPayment.status === 'refunded') {
    // Collected and fully returned at the gateway before we ever recorded it.
    await recordFailedAttempt(
      local.id,
      gatewayPayment.id,
      'This payment was refunded by the payment gateway',
    );
    return 'FAILED';
  }
  if (gatewayPayment.status !== 'captured') {
    await prisma.payment.updateMany({
      where: { id: local.id, paymentStatus: PaymentStatus.CREATED },
      data: { paymentStatus: PaymentStatus.PENDING },
    });
    return 'PENDING';
  }

  // 4. The money is collected. Record it and decide what it means for the order,
  //    in one transaction, holding the order lock.
  const captured = gatewayPayment;
  const settled = await prisma.$transaction(async (tx) => {
    await lockOrderRow(tx, local.orderId);

    const order = await tx.order.findUniqueOrThrow({
      where: { id: local.orderId },
      select: {
        status: true,
        paymentStatus: true,
        shopOrders: { select: { status: true, subtotal: true } },
      },
    });
    const payment = await tx.payment.findUniqueOrThrow({
      where: { id: local.id },
      select: { paymentStatus: true, amount: true },
    });

    // Someone else settled this same payment while we were talking to the gateway.
    if (isCaptured(payment.paymentStatus)) {
      const surplus = await tx.refund.findUnique({
        where: {
          paymentId_idempotencyKey: { paymentId: local.id, idempotencyKey: SURPLUS_REFUND_KEY },
        },
        select: { id: true },
      });
      return { outcome: surplus ? ('REFUND_STARTED' as const) : ('PAID' as const), refundId: null };
    }

    const paidAt = new Date();
    await tx.payment.update({
      where: { id: local.id },
      data: {
        paymentStatus: PaymentStatus.SUCCESS,
        gatewayPaymentId: captured.id,
        gatewayMethod: captured.method,
        failureReason: null,
        paidAt,
      },
    });

    // What the order costs right now. We hold the order lock, so no part of it
    // can be cancelled while we decide.
    const amountDue = getAmountDue(order.shopOrders);

    if (isOrderPayable(order) && payment.amount.gte(amountDue)) {
      await tx.order.update({
        where: { id: local.orderId },
        data: { paymentStatus: OrderPaymentStatus.PAID, paidAt },
      });
      // The only place a payment-success notification is created: here, after
      // the gateway confirmed the payment, in the transaction that marks it paid.
      await notifyPaymentSucceeded(tx, local.orderId, payment.amount);

      // PAID TOO MUCH. A shop cancelled its part after this attempt was started
      // but before the money was collected, so the attempt was for more than
      // the order now costs. The order is paid; the difference goes straight
      // back, recorded in this same transaction.
      const overpaid = payment.amount.sub(amountDue);
      if (overpaid.gt(0)) {
        const refund = await createPendingRefund(tx, {
          paymentId: local.id,
          amount: overpaid,
          reason: 'Part of the order was cancelled before this payment was collected',
          idempotencyKey: OVERPAID_REFUND_KEY,
          requestedById: null,
        });
        return { outcome: 'PAID' as const, refundId: refund.id };
      }
      return { outcome: 'PAID' as const, refundId: null };
    }

    // LATE, DUPLICATE OR INSUFFICIENT PAYMENT. The order is already paid by
    // another attempt, or it was cancelled or expired and its stock has gone
    // back on sale (or, which should never happen, the attempt was for less
    // than the order costs). We do not pretend the order is paid. The payment is recorded truthfully as
    // collected, and a full refund is opened in the same transaction, so there
    // is never a moment where the money is held without a refund on record.
    const refund = await createPendingRefund(tx, {
      paymentId: local.id,
      amount: payment.amount,
      reason:
        order.paymentStatus === OrderPaymentStatus.PAID
          ? 'The order had already been paid by another payment'
          : isOrderPayable(order)
            ? 'This payment did not cover the amount due for the order'
            : 'The order was cancelled or had expired before this payment arrived',
      idempotencyKey: SURPLUS_REFUND_KEY,
      requestedById: null,
    });
    return { outcome: 'REFUND_STARTED' as const, refundId: refund.id };
  });

  // 5. Send the automatic refund, outside the transaction (it is a network call).
  //    If the gateway cannot be reached the refund stays PENDING on record and
  //    is sent again by retryPendingRefunds(); see README "Refunds".
  if (settled.refundId) {
    await sendAutomaticRefund(settled.refundId);
  }

  return settled.outcome;
}
