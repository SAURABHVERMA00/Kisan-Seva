import type { z } from 'zod';
import type {
  adminListProductsQuerySchema,
  createProductSchema,
  updateProductSchema,
} from './product.validation';

/** Request shapes, derived from the Zod schemas so they can never drift apart. */
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;

/**
 * Filters for listing products. The public list uses the same shape
 * without `isActive`, because the public only ever sees active products.
 */
export type ListProductsQuery = z.infer<typeof adminListProductsQuerySchema>;
