import { Router } from 'express';
import { UserRole } from '../../generated/prisma/enums';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate';
import * as orderController from './order.controller';
import {
  cancelOrderSchema,
  checkoutSchema,
  listOrdersQuerySchema,
  orderIdParamsSchema,
} from './order.validation';

/**
 * Farmer-facing order routes. Mounted at /api/orders in app.ts.
 *
 *   - Checkout is for FARMERs only (only farmers have a cart).
 *   - Viewing and cancelling are also open to SHOP_OWNERs, because a farmer who
 *     later opens a shop changes role and must not lose access to the orders
 *     they placed before. Either way a user only ever reaches their OWN orders;
 *     that is enforced in order.service.ts.
 */
export const orderRouter = Router();

orderRouter.use(authenticate);

const buyers = authorize(UserRole.FARMER, UserRole.SHOP_OWNER);
const checkOrderId = validateParams(orderIdParamsSchema);

// Fixed paths must come before '/:orderId'.
orderRouter.post(
  '/checkout',
  authorize(UserRole.FARMER),
  validateBody(checkoutSchema),
  orderController.checkout,
);

orderRouter.get('/', buyers, validateQuery(listOrdersQuerySchema), orderController.listOrders);
orderRouter.get('/:orderId', buyers, checkOrderId, orderController.getOrder);
orderRouter.patch(
  '/:orderId/cancel',
  buyers,
  checkOrderId,
  validateBody(cancelOrderSchema),
  orderController.cancelOrder,
);
