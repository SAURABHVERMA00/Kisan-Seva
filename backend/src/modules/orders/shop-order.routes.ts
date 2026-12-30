import { Router } from 'express';
import { UserRole } from '../../generated/prisma/enums';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate';
import {
  listShopOrdersQuerySchema,
  shopOrderIdParamsSchema,
  updateShopOrderStatusSchema,
} from './order.validation';
import * as shopOrderController from './shop-order.controller';

/**
 * Shop-owner order routes. Mounted at /api/shop-orders in app.ts.
 * The two lines below make every route SHOP_OWNER-only. Which shop orders an
 * owner may touch (only those of their own shops) is enforced in shop-order.service.ts.
 */
export const shopOrderRouter = Router();

shopOrderRouter.use(authenticate);
shopOrderRouter.use(authorize(UserRole.SHOP_OWNER));

const checkShopOrderId = validateParams(shopOrderIdParamsSchema);

shopOrderRouter.get(
  '/',
  validateQuery(listShopOrdersQuerySchema),
  shopOrderController.listShopOrders,
);
shopOrderRouter.get('/:shopOrderId', checkShopOrderId, shopOrderController.getShopOrder);
shopOrderRouter.patch(
  '/:shopOrderId/status',
  checkShopOrderId,
  validateBody(updateShopOrderStatusSchema),
  shopOrderController.updateStatus,
);
