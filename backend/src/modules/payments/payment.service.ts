import { prisma } from '../../config/prisma';
import { Prisma } from '../../generated/prisma/client';
import { OrderPaymentStatus, OrderStatus } from '../../generated/prisma/enums';
import { AppError } from '../../utils/AppError';
import { buildPagination, toSkipTake } from '../../utils/pagination';
import { generateReference } from '../../utils/reference';
import { getAmountDue, getPaymentDeadline, isOrderPayable } from '../orders/order.rules';
import { lockOrderRow } from '../orders/order.shared';
import { expireOrderInTransaction } from './payment.expiry';
import { getPaymentGateway } from './payment.gateway';
import { reconcileGatewayPayment } from './payment.reconcile';
import { refundSelect, toRefundView } from './payment.refund';
import { OPEN_PAYMENT_STATUSES, toMinorUnits } from './payment.rules';
import type { ListPaymentsQuery, VerifyPaymentInput } from './payment.types';

/**
 * Payment logic for farmers: start a payment, confirm it, see the history.
 *
 * How a payment works, in four steps:
 *
 *   1. initiate  We create a "gateway order" at Razorpay for what the order still
 *                costs (its parts that are not cancelled) and remember it in a
 *                Payment row (status CREATED).
 *   2. pay       The frontend opens Razorpay's checkout form with that gateway
 *                order. Card or UPI details go from the browser straight to
 *                Razorpay; this server never sees them.
 *   3. verify    The frontend sends us what Razorpay returned. We check the
 *                signature, then ask Razorpay ourselves, and only then mark the
 *                order PAID (see payment.reconcile.ts).
 *   4. webhook   Razorpay also tells us directly, in case the browser never
 *                comes back. It goes through the same check (payment.webhook.ts).
 */

const CURRENCY = 'INR';

// ── What we read and how we present it ───────────────────────

const paymentSelect = {
  id: true,
  orderId: true,
  paymentReference: true,
  paymentStatus: true,
  amount: true,
  currency: true,
  amountRefunded: true,
  paymentMethod: true,
  gatewayMethod: true,
  failureReason: true,
  paidAt: true,
  createdAt: true,
  refunds: { select: refundSelect, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
} satisfies Prisma.PaymentSelect;

type PaymentRow = Prisma.PaymentGetPayload<{ select: typeof paymentSelect }>;

/**
 * A payment as the API returns it. Deliberately absent: gateway order and
 * payment IDs, signatures, and anything else the gateway sent us.
 */
function toPaymentView(payment: PaymentRow) {
  return {
    id: payment.id,
    orderId: payment.orderId,
    paymentReference: payment.paymentReference,
    status: payment.paymentStatus,
    amount: payment.amount.toFixed(2),
    currency: payment.currency,
    amountRefunded: payment.amountRefunded.toFixed(2),
    paymentMethod: payment.paymentMethod,
    // "upi", "card", "netbanking"... once the gateway has told us.
    method: payment.gatewayMethod,
    failureReason: payment.failureReason,
    createdAt: payment.createdAt,
    paidAt: payment.paidAt,
    refunds: payment.refunds.map(toRefundView),
  };
}

const ORDER_NOT_FOUND = 'Order not found';
const PAYMENT_NOT_FOUND = 'Payment not found';

// ── 1. Initiate ──────────────────────────────────────────────

/**
 * Starts (or resumes) paying for an order.
 *
 * Calling it twice for the same order returns the SAME gateway order instead of
 * creating another, so a double click or a page reload costs nothing. The order
 * row is locked for the duration, which is what makes that reliable: a second
 * request waits, then finds the attempt the first one created.
 *
 * The gateway is called while the lock is held. That keeps the logic simple and
 * strictly prevents duplicates; the price is that one database connection waits
 * on a network call, which is bounded by the gateway timeout (10 s).
 */
export async function initiatePayment(userId: string, orderId: string) {
  const gateway = getPaymentGateway();

  const result = await prisma.$transaction(
    async (tx) => {
      // Ownership first: someone else's order looks exactly like a missing one.
      const owned = await tx.order.findFirst({
        where: { id: orderId, userId },
        select: { id: true },
      });
      if (!owned) {
        throw new AppError(404, ORDER_NOT_FOUND);
      }

      await lockOrderRow(tx, orderId);

      const order = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        select: {
          id: true,
          orderNumber: true,
          status: true,
          paymentStatus: true,
          createdAt: true,
          shopOrders: { select: { status: true, subtotal: true } },
          payments: {
            where: { paymentStatus: { in: OPEN_PAYMENT_STATUSES } },
            select: { ...paymentSelect, gatewayOrderId: true },
            orderBy: { createdAt: 'desc' },
          },
        },
      });

      if (order.paymentStatus === OrderPaymentStatus.PAID) {
        throw new AppError(409, 'This order has already been paid');
      }
      if (order.paymentStatus === OrderPaymentStatus.EXPIRED) {
        throw new AppError(
          409,
          'The time for paying this order has run out. Please place a new order.',
        );
      }
      if (order.status === OrderStatus.CANCELLED) {
        throw new AppError(409, 'This order has been cancelled and can no longer be paid');
      }

      const expiresAt = getPaymentDeadline(order.createdAt);
      if (expiresAt.getTime() <= Date.now()) {
        // Too late. Expire it right now instead of waiting for the timer, so the
        // stock goes back on sale. We return (not throw) so this is committed.
        await expireOrderInTransaction(tx, order.id);
        return { expired: true as const };
      }

      // The amount is ALWAYS worked out here from the stored order: the parts
      // that are not cancelled. Nothing from the request. We hold the order
      // lock, so no part can be cancelled while we do this.
      const amountDue = getAmountDue(order.shopOrders);
      const amountMinor = toMinorUnits(amountDue);

      // Reuse an unfinished attempt for the same amount, if there is one. (An
      // older attempt for a different amount is left alone: if the farmer still
      // pays it, the difference is refunded automatically; see payment.reconcile.ts.)
      const open = order.payments.find(
        (payment) => payment.gatewayOrderId && payment.amount.equals(amountDue),
      );
      if (open?.gatewayOrderId) {
        return {
          expired: false as const,
          reused: true,
          payment: open,
          gatewayOrderId: open.gatewayOrderId,
          amountMinor,
          orderNumber: order.orderNumber,
          expiresAt,
        };
      }

      const paymentReference = generateReference('PAY');
      const gatewayOrder = await gateway.createOrder({
        amountMinor,
        currency: CURRENCY,
        receipt: paymentReference,
        // Shown in the Razorpay dashboard, to find our order from theirs.
        notes: { orderNumber: order.orderNumber, paymentReference },
      });

      const payment = await tx.payment.create({
        data: {
          orderId: order.id,
          paymentReference,
          gateway: gateway.name,
          gatewayOrderId: gatewayOrder.id,
          amount: amountDue,
          currency: CURRENCY,
        },
        select: paymentSelect,
      });

      return {
        expired: false as const,
        reused: false,
        payment,
        gatewayOrderId: gatewayOrder.id,
        amountMinor,
        orderNumber: order.orderNumber,
        expiresAt,
      };
    },
    // Leave room for the gateway call (10 s) on top of the database work.
    { timeout: 20_000, maxWait: 10_000 },
  );

  if (result.expired) {
    throw new AppError(
      409,
      'The time for paying this order has run out. The order was cancelled; please place a new order.',
    );
  }

  return {
    reused: result.reused,
    payment: toPaymentView(result.payment),
    // Exactly what the frontend passes to Razorpay's checkout form.
    // keyId is the PUBLIC key. The key secret is never sent anywhere.
    checkout: {
      keyId: gateway.publicKeyId,
      gatewayOrderId: result.gatewayOrderId,
      // In paise, as Razorpay expects: 459125 means Rs 4591.25.
      amount: result.amountMinor,
      currency: CURRENCY,
      orderNumber: result.orderNumber,
      expiresAt: result.expiresAt,
    },
  };
}

// ── 3. Verify ────────────────────────────────────────────────

/**
 * Confirms a payment the farmer's browser says it made.
 *
 * What the browser sends is treated as a claim, checked in this order:
 *
 *   1. We have a payment attempt with this gateway order ID, and it belongs to
 *      an order of the logged-in farmer.
 *   2. The signature is genuine: only Razorpay and this server know the key
 *      secret, so nobody else could have produced it for these two IDs.
 *   3. Razorpay's own API confirms the payment, its order, amount and currency
 *      (inside reconcileGatewayPayment).
 *
 * Sending the same verification again simply returns the same result.
 */
export async function verifyPayment(userId: string, input: VerifyPaymentInput) {
  const gateway = getPaymentGateway();

  const payment = await prisma.payment.findFirst({
    where: { gatewayOrderId: input.razorpay_order_id, order: { userId } },
    select: { id: true },
  });
  if (!payment) {
    throw new AppError(404, PAYMENT_NOT_FOUND);
  }

  const genuine = gateway.verifyCheckoutSignature({
    gatewayOrderId: input.razorpay_order_id,
    gatewayPaymentId: input.razorpay_payment_id,
    signature: input.razorpay_signature,
  });
  if (!genuine) {
    throw new AppError(400, 'Payment verification failed: the signature is not valid');
  }

  const outcome = await reconcileGatewayPayment(payment.id, input.razorpay_payment_id);

  const updated = await prisma.payment.findUniqueOrThrow({
    where: { id: payment.id },
    select: {
      ...paymentSelect,
      order: { select: { id: true, orderNumber: true, status: true, paymentStatus: true } },
    },
  });

  return { outcome, payment: toPaymentView(updated), order: updated.order };
}

// ── History ──────────────────────────────────────────────────

/** Every payment attempt for one of the user's own orders, newest first. */
export async function getOrderPayments(userId: string, orderId: string) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId },
    select: {
      id: true,
      orderNumber: true,
      status: true,
      paymentStatus: true,
      totalAmount: true,
      paidAt: true,
      createdAt: true,
      shopOrders: { select: { status: true, subtotal: true } },
      payments: { select: paymentSelect, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }] },
    },
  });
  if (!order) {
    throw new AppError(404, ORDER_NOT_FOUND);
  }
  const payable = isOrderPayable(order);

  return {
    order: {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      paymentStatus: order.paymentStatus,
      totalAmount: order.totalAmount.toFixed(2),
      paidAt: order.paidAt,
      // Both only while the order can still be paid. amountDue leaves out
      // the parts that were cancelled, so it can be less than totalAmount.
      amountDue: payable ? getAmountDue(order.shopOrders).toFixed(2) : null,
      paymentDueBy: payable ? getPaymentDeadline(order.createdAt) : null,
    },
    payments: order.payments.map(toPaymentView),
  };
}

// ── Super Admin ──────────────────────────────────────────────

/**
 * All payments, newest first, optionally by status or for one order number.
 * Used to find payments that need attention, e.g. REFUND_PENDING.
 */
export async function listPayments(query: ListPaymentsQuery) {
  const { page, limit, status, orderNumber } = query;
  const where: Prisma.PaymentWhereInput = {
    ...(status ? { paymentStatus: status } : {}),
    ...(orderNumber ? { order: { orderNumber } } : {}),
  };

  const [total, payments] = await prisma.$transaction([
    prisma.payment.count({ where }),
    prisma.payment.findMany({
      where,
      select: {
        ...paymentSelect,
        order: { select: { orderNumber: true, status: true, paymentStatus: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      ...toSkipTake(page, limit),
    }),
  ]);

  return {
    payments: payments.map((payment) => ({ ...toPaymentView(payment), order: payment.order })),
    pagination: buildPagination(page, limit, total),
  };
}
