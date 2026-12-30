import type { z } from 'zod';
import type {
  createRefundSchema,
  initiatePaymentSchema,
  listPaymentsQuerySchema,
  verifyPaymentSchema,
} from './payment.validation';

/** Request shapes, derived from the Zod schemas so they can never drift apart. */
export type InitiatePaymentInput = z.infer<typeof initiatePaymentSchema>;
export type VerifyPaymentInput = z.infer<typeof verifyPaymentSchema>;
export type ListPaymentsQuery = z.infer<typeof listPaymentsQuerySchema>;
export type CreateRefundInput = z.infer<typeof createRefundSchema>;
