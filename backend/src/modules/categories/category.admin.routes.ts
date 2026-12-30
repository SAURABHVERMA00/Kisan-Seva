import { Router } from 'express';
import { UserRole } from '../../generated/prisma/enums';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate';
import * as categoryController from './category.controller';
import {
  adminListCategoriesQuerySchema,
  categoryIdParamsSchema,
  createCategorySchema,
  updateCategorySchema,
} from './category.validation';

/**
 * Super Admin category routes. Mounted at /api/admin/categories in app.ts.
 * The two lines below protect every route in this file.
 */
export const categoryAdminRouter = Router();

categoryAdminRouter.use(authenticate);
categoryAdminRouter.use(authorize(UserRole.SUPER_ADMIN));

const checkCategoryId = validateParams(categoryIdParamsSchema);

categoryAdminRouter.get(
  '/',
  validateQuery(adminListCategoriesQuerySchema),
  categoryController.adminListCategories,
);
categoryAdminRouter.post(
  '/',
  validateBody(createCategorySchema),
  categoryController.createCategory,
);
categoryAdminRouter.get('/:categoryId', checkCategoryId, categoryController.adminGetCategory);
categoryAdminRouter.patch(
  '/:categoryId',
  checkCategoryId,
  validateBody(updateCategorySchema),
  categoryController.updateCategory,
);
categoryAdminRouter.delete('/:categoryId', checkCategoryId, categoryController.deleteCategory);
