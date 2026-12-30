import { Router } from 'express';
import { validateParams, validateQuery } from '../../middleware/validate';
import * as productController from './product.controller';
import { listProductsQuerySchema, productIdParamsSchema } from './product.validation';

/**
 * Public catalog routes. Mounted at /api/products in app.ts.
 * No login is needed: anyone can browse the catalog, like a shop window.
 * Only active products in active categories are ever returned here.
 */
export const productRouter = Router();

productRouter.get('/', validateQuery(listProductsQuerySchema), productController.listProducts);
productRouter.get(
  '/:productId',
  validateParams(productIdParamsSchema),
  productController.getProduct,
);
