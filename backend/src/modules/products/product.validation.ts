import { z } from 'zod';
import { booleanQuerySchema, httpUrlSchema, uuidSchema } from '../../utils/commonSchemas';
import { paginationQuery } from '../../utils/pagination';

export const productIdParamsSchema = z.object({ productId: uuidSchema });

/** Fields a Super Admin may set. Note what is missing: id, isActive, createdAt, updatedAt. */
const productFields = {
  name: z
    .string()
    .trim()
    .min(2, 'Product name must be at least 2 characters')
    .max(150, 'Product name must be at most 150 characters'),
  brand: z
    .string()
    .trim()
    .min(2, 'Brand must be at least 2 characters')
    .max(100, 'Brand must be at most 100 characters'),
  description: z.string().trim().max(2000, 'Description must be at most 2000 characters'),
  // Nutrient content, e.g. "46% N" or "NPK 10:26:26".
  composition: z.string().trim().max(200, 'Composition must be at most 200 characters'),
  // The pack being sold, e.g. "45 kg bag" or "1 litre bottle".
  unit: z.string().trim().min(1, 'Unit is required').max(30, 'Unit must be at most 30 characters'),
  categoryId: uuidSchema,
  imageUrl: httpUrlSchema,
};

export const createProductSchema = z.object({
  name: productFields.name,
  brand: productFields.brand,
  description: productFields.description.optional(),
  composition: productFields.composition.optional(),
  unit: productFields.unit,
  categoryId: productFields.categoryId,
  imageUrl: productFields.imageUrl.optional(),
});

/**
 * Every field is optional, but at least one must be sent.
 * `null` clears description, composition or imageUrl.
 * isActive is not here on purpose: use the activate / deactivate endpoints.
 */
export const updateProductSchema = z
  .object({
    name: productFields.name,
    brand: productFields.brand,
    description: productFields.description.nullable(),
    composition: productFields.composition.nullable(),
    unit: productFields.unit,
    categoryId: productFields.categoryId,
    imageUrl: productFields.imageUrl.nullable(),
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, 'Send at least one field to update');

/** Query string for GET /api/products. */
export const listProductsQuerySchema = z.object({
  ...paginationQuery,
  // Matches product name or brand.
  search: z.string().trim().min(1).max(100).optional(),
  categoryId: uuidSchema.optional(),
  sortBy: z.enum(['name', 'createdAt']).default('name'),
  sortOrder: z.enum(['asc', 'desc']).default('asc'),
});

/** Query string for GET /api/admin/products: the same, plus a filter on isActive. */
export const adminListProductsQuerySchema = listProductsQuerySchema.extend({
  isActive: booleanQuerySchema.optional(),
});
