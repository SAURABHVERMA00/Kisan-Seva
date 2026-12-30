import { Router } from 'express';
import { UserRole } from '../../generated/prisma/enums';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { validateBody, validateParams } from '../../middleware/validate';
import * as shopController from './shop.controller';
import {
  documentParamsSchema,
  documentSchema,
  registerShopSchema,
  shopIdParamsSchema,
  updateShopSchema,
} from './shop.validation';

/**
 * Owner-facing shop routes. Mounted at /api/shops in app.ts.
 *
 * Who may call what:
 *   - FARMER and SHOP_OWNER can apply for a shop and manage their own shops.
 *     (A FARMER has to be allowed in: they are a FARMER until their first shop is approved.)
 *   - SUPER_ADMIN may only read here; decisions are made under /api/admin/shops.
 * "Their own" is enforced in shop.service.ts on every shop-specific request.
 */
export const shopRouter = Router();

const applicantsAndOwners = authorize(UserRole.FARMER, UserRole.SHOP_OWNER);
const checkShopId = validateParams(shopIdParamsSchema);

// Every route below needs a valid token.
shopRouter.use(authenticate);

// Fixed paths must come before '/:shopId', or "my-shops" would be read as a shop ID.
shopRouter.post(
  '/register',
  applicantsAndOwners,
  validateBody(registerShopSchema),
  shopController.registerShop,
);
shopRouter.get('/my-shops', applicantsAndOwners, shopController.getMyShops);

shopRouter.get('/:shopId', checkShopId, shopController.getShop);
shopRouter.patch(
  '/:shopId',
  applicantsAndOwners,
  checkShopId,
  validateBody(updateShopSchema),
  shopController.updateShop,
);
shopRouter.post('/:shopId/resubmit', applicantsAndOwners, checkShopId, shopController.resubmitShop);

shopRouter.get('/:shopId/documents', checkShopId, shopController.getDocuments);
shopRouter.post(
  '/:shopId/documents',
  applicantsAndOwners,
  checkShopId,
  validateBody(documentSchema),
  shopController.addDocument,
);
shopRouter.delete(
  '/:shopId/documents/:documentId',
  applicantsAndOwners,
  validateParams(documentParamsSchema),
  shopController.deleteDocument,
);
