import { Router } from 'express';
import { UserRole } from '../../generated/prisma/enums';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate';
import * as productController from './product.controller';
import {
  adminListProductsQuerySchema,
  createProductSchema,
  productIdParamsSchema,
  updateProductSchema,
} from './product.validation';

/**
 * Super Admin catalog routes. Mounted at /api/admin/products in app.ts.
 * The two lines below protect every route in this file, so shop owners
 * and farmers can never create or change catalog products.
 *
 * There is deliberately no DELETE route: products are deactivated, never deleted.
 */
export const productAdminRouter = Router();

productAdminRouter.use(authenticate);
productAdminRouter.use(authorize(UserRole.SUPER_ADMIN));

const checkProductId = validateParams(productIdParamsSchema);

productAdminRouter.get(
  '/',
  validateQuery(adminListProductsQuerySchema),
  productController.adminListProducts,
);
productAdminRouter.post('/', validateBody(createProductSchema), productController.createProduct);
productAdminRouter.get('/:productId', checkProductId, productController.adminGetProduct);
productAdminRouter.patch(
  '/:productId',
  checkProductId,
  validateBody(updateProductSchema),
  productController.updateProduct,
);
productAdminRouter.patch(
  '/:productId/deactivate',
  checkProductId,
  productController.deactivateProduct,
);
productAdminRouter.patch('/:productId/activate', checkProductId, productController.activateProduct);
