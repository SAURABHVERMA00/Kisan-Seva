import { z } from 'zod';
import { booleanQuerySchema, uuidSchema } from '../../utils/commonSchemas';
import { paginationQuery } from '../../utils/pagination';

export const categoryIdParamsSchema = z.object({ categoryId: uuidSchema });

const name = z
  .string()
  .trim()
  .min(2, 'Category name must be at least 2 characters')
  .max(80, 'Category name must be at most 80 characters');

const description = z.string().trim().max(500, 'Description must be at most 500 characters');

export const createCategorySchema = z.object({
  name,
  description: description.optional(),
});

/** Every field is optional, but at least one must be sent. `null` clears the description. */
export const updateCategorySchema = z
  .object({
    name,
    description: description.nullable(),
    isActive: z.boolean(),
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, 'Send at least one field to update');

/** Query string for GET /api/categories. */
export const listCategoriesQuerySchema = z.object({
  ...paginationQuery,
  search: z.string().trim().min(1).max(80).optional(),
});

/** Query string for GET /api/admin/categories: the same, plus a filter on isActive. */
export const adminListCategoriesQuerySchema = listCategoriesQuerySchema.extend({
  isActive: booleanQuerySchema.optional(),
});
