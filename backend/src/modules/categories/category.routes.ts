import { Router } from 'express';
import { validateParams, validateQuery } from '../../middleware/validate';
import * as categoryController from './category.controller';
import { categoryIdParamsSchema, listCategoriesQuerySchema } from './category.validation';

/**
 * Public category routes. Mounted at /api/categories in app.ts.
 * No login is needed: anyone can browse the catalog, like a shop window.
 * Only active categories and active products are ever returned here.
 */
export const categoryRouter = Router();

categoryRouter.get(
  '/',
  validateQuery(listCategoriesQuerySchema),
  categoryController.listCategories,
);
categoryRouter.get(
  '/:categoryId',
  validateParams(categoryIdParamsSchema),
  categoryController.getCategory,
);
