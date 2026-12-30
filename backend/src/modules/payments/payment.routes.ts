import { Router } from 'express';
import { UserRole } from '../../generated/prisma/enums';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { paymentLimiter } from '../../middleware/rateLimit';
import { validateBody, validateParams } from '../../middleware/validate';
import * as paymentController from './payment.controller';
import {
  initiatePaymentSchema,
  orderIdParamsSchema,
  verifyPaymentSchema,
} from './payment.validation';

/**
 * Farmer-facing payment routes. Mounted at /api/payments in app.ts.
 *
 * The webhook (POST /api/payments/webhook) is NOT here: it has no login and
 * needs the raw request body, so it is mounted on its own. See payment.webhook.ts.
 *
 *   - Starting and confirming a payment are for FARMERs only.
 *   - History is also open to SHOP_OWNERs, for the same reason as order viewing:
 *     a farmer who later opens a shop changes role and must still be able to see
 *     what happened to the payments of orders they placed before.
 *
 * Either way a user only ever reaches payments of their OWN orders; that is
 * enforced in payment.service.ts.
 */
export const paymentRouter = Router();

paymentRouter.use(authenticate);

paymentRouter.post(
  '/initiate',
  authorize(UserRole.FARMER),
  paymentLimiter,
  validateBody(initiatePaymentSchema),
  paymentController.initiatePayment,
);

paymentRouter.post(
  '/verify',
  authorize(UserRole.FARMER),
  paymentLimiter,
  validateBody(verifyPaymentSchema),
  paymentController.verifyPayment,
);

paymentRouter.get(
  '/order/:orderId',
  authorize(UserRole.FARMER, UserRole.SHOP_OWNER),
  validateParams(orderIdParamsSchema),
  paymentController.getOrderPayments,
);
