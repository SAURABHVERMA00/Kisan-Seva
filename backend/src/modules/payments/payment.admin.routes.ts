import { Router } from 'express';
import { UserRole } from '../../generated/prisma/enums';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate';
import * as paymentController from './payment.controller';
import {
  createRefundSchema,
  listPaymentsQuerySchema,
  paymentIdParamsSchema,
} from './payment.validation';

/**
 * Super Admin payment routes. Mounted at /api/admin/payments in app.ts.
 * Refunds move real money, so only a Super Admin can ask for one.
 */
export const paymentAdminRouter = Router();

paymentAdminRouter.use(authenticate, authorize(UserRole.SUPER_ADMIN));

paymentAdminRouter.get('/', validateQuery(listPaymentsQuerySchema), paymentController.listPayments);

paymentAdminRouter.post(
  '/:paymentId/refunds',
  validateParams(paymentIdParamsSchema),
  validateBody(createRefundSchema),
  paymentController.createRefund,
);
