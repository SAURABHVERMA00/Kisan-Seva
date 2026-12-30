import type { Request, Response } from 'express';
import { getAuthUser } from '../../utils/getAuthUser';
import type { ReconcileOutcome } from './payment.reconcile';
import * as refundService from './payment.refund';
import * as paymentService from './payment.service';
import type {
  CreateRefundInput,
  InitiatePaymentInput,
  ListPaymentsQuery,
  VerifyPaymentInput,
} from './payment.types';

/** Payment controllers. The user's ID always comes from the login token. */

export async function initiatePayment(req: Request, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const { orderId } = req.body as InitiatePaymentInput;
  const result = await paymentService.initiatePayment(user.id, orderId);

  // 201 when a new attempt was created, 200 when an unfinished one was returned.
  res.status(result.reused ? 200 : 201).json({
    success: true,
    message: result.reused
      ? 'A payment is already in progress for this order'
      : 'Payment started. Complete it in the payment window.',
    data: { payment: result.payment, checkout: result.checkout },
  });
}

/** What to tell the farmer, and with which HTTP status, for each result of a verification. */
const VERIFY_RESPONSES: Record<ReconcileOutcome, { status: number; message: string }> = {
  PAID: { status: 200, message: 'Payment successful. Your order is paid.' },
  PENDING: {
    status: 202,
    message: 'Your payment is still being processed. Check again in a moment.',
  },
  FAILED: { status: 402, message: 'The payment failed. You can try again.' },
  NOT_COLLECTED: {
    status: 409,
    message:
      'This order can no longer be paid, so your payment was not collected. Any amount held by your bank will be released.',
  },
  REFUND_STARTED: {
    status: 409,
    message:
      'This order could no longer accept a payment, so the amount you paid is being refunded in full.',
  },
};

export async function verifyPayment(req: Request, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const { outcome, payment, order } = await paymentService.verifyPayment(
    user.id,
    req.body as VerifyPaymentInput,
  );
  const { status, message } = VERIFY_RESPONSES[outcome];

  res.status(status).json({ success: status < 400, message, data: { payment, order } });
}

export async function getOrderPayments(
  req: Request<{ orderId: string }>,
  res: Response,
): Promise<void> {
  const user = getAuthUser(req);
  const result = await paymentService.getOrderPayments(user.id, req.params.orderId);

  res.json({ success: true, message: 'Payment history fetched successfully', data: result });
}

// ── Super Admin ──────────────────────────────────────────────

export async function listPayments(_req: Request, res: Response): Promise<void> {
  const result = await paymentService.listPayments(res.locals.query as ListPaymentsQuery);

  res.json({ success: true, message: 'Payments fetched successfully', data: result });
}

export async function createRefund(
  req: Request<{ paymentId: string }>,
  res: Response,
): Promise<void> {
  const admin = getAuthUser(req);
  const { refund, created } = await refundService.requestRefund(
    admin.id,
    req.params.paymentId,
    req.body as CreateRefundInput,
  );

  res.status(created ? 201 : 200).json({
    success: true,
    message: created
      ? 'Refund requested'
      : 'This refund was already requested; returning the existing one',
    data: { refund },
  });
}
