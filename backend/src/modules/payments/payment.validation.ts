import { z } from 'zod';
import { PaymentStatus } from '../../generated/prisma/enums';
import { uuidSchema } from '../../utils/commonSchemas';
import { paginationQuery } from '../../utils/pagination';

// ── URL parameters ───────────────────────────────────────────

export const orderIdParamsSchema = z.object({ orderId: uuidSchema });
export const paymentIdParamsSchema = z.object({ paymentId: uuidSchema });

// ── Farmer ───────────────────────────────────────────────────

/**
 * Starting a payment only says WHICH order. The amount and currency come from
 * the stored order; an amount sent here is ignored.
 */
export const initiatePaymentSchema = z.object({ orderId: uuidSchema });

/** Razorpay IDs look like "order_Ab12Cd34Ef56Gh" / "pay_Ab12Cd34Ef56Gh". */
const gatewayId = (prefix: string) =>
  z
    .string()
    .trim()
    .regex(new RegExp(`^${prefix}_[A-Za-z0-9]{6,40}$`), `Must be a valid ${prefix}_ identifier`);

/**
 * The three values Razorpay's checkout form gives the browser after a payment.
 * The field names are Razorpay's own, so the frontend can pass them on unchanged.
 * They are only a claim; the server checks the signature and then asks Razorpay.
 */
export const verifyPaymentSchema = z.object({
  razorpay_order_id: gatewayId('order'),
  razorpay_payment_id: gatewayId('pay'),
  razorpay_signature: z
    .string()
    .trim()
    .regex(/^[0-9a-f]{64}$/i, 'Must be a valid signature'),
});

// ── Super Admin ──────────────────────────────────────────────

export const listPaymentsQuerySchema = z.object({
  ...paginationQuery,
  status: z.enum(PaymentStatus).optional(),
  // The payments of one order, e.g. ?orderNumber=AGM-20261230-7K3QXD
  orderNumber: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{5,40}$/, 'Must be a valid order number')
    .optional(),
});

export const createRefundSchema = z.object({
  /** Rupees with at most two decimals, as text: "250.00". Left out = everything refundable. */
  amount: z
    .string()
    .trim()
    .regex(
      /^\d{1,8}(\.\d{1,2})?$/,
      'Amount must be a number with at most 2 decimals, e.g. "250.00"',
    )
    .refine((value) => Number(value) > 0, 'Amount must be greater than 0')
    .optional(),
  reason: z
    .string({ error: 'A reason is required' })
    .trim()
    .min(5, 'Reason must be at least 5 characters')
    .max(500, 'Reason must be at most 500 characters'),
  /**
   * Any text you choose, unique per refund you intend to make. Sending the same
   * key twice returns the first refund instead of paying out a second time.
   */
  idempotencyKey: z
    .string({ error: 'An idempotencyKey is required' })
    .trim()
    .regex(/^[A-Za-z0-9_-]{8,64}$/, 'idempotencyKey must be 8-64 letters, digits, "-" or "_"'),
});
