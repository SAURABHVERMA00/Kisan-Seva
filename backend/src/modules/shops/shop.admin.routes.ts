import { Router } from 'express';
import { UserRole } from '../../generated/prisma/enums';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate';
import * as adminController from './shop.admin.controller';
import {
  documentParamsSchema,
  listShopsQuerySchema,
  reasonSchema,
  shopIdParamsSchema,
  verifyDocumentSchema,
} from './shop.validation';

/**
 * Super Admin shop routes. Mounted at /api/admin/shops in app.ts.
 * The two lines below protect every route in this file, so a new route
 * added here can never be left unprotected by mistake.
 */
export const shopAdminRouter = Router();

shopAdminRouter.use(authenticate);
shopAdminRouter.use(authorize(UserRole.SUPER_ADMIN));

const checkShopId = validateParams(shopIdParamsSchema);

shopAdminRouter.get('/', validateQuery(listShopsQuerySchema), adminController.listShops);
shopAdminRouter.get('/:shopId', checkShopId, adminController.getShop);

shopAdminRouter.patch('/:shopId/review', checkShopId, adminController.startReview);
shopAdminRouter.patch('/:shopId/approve', checkShopId, adminController.approveShop);
shopAdminRouter.patch(
  '/:shopId/reject',
  checkShopId,
  validateBody(reasonSchema),
  adminController.rejectShop,
);
shopAdminRouter.patch(
  '/:shopId/suspend',
  checkShopId,
  validateBody(reasonSchema),
  adminController.suspendShop,
);
shopAdminRouter.patch('/:shopId/reactivate', checkShopId, adminController.reactivateShop);

shopAdminRouter.patch(
  '/:shopId/documents/:documentId',
  validateParams(documentParamsSchema),
  validateBody(verifyDocumentSchema),
  adminController.verifyDocument,
);
