import type { z } from 'zod';
import type {
  adminListCategoriesQuerySchema,
  createCategorySchema,
  updateCategorySchema,
} from './category.validation';

/** Request shapes, derived from the Zod schemas so they can never drift apart. */
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

/**
 * Filters for listing categories. The public list uses the same shape
 * without `isActive`, because the public only ever sees active categories.
 */
export type ListCategoriesQuery = z.infer<typeof adminListCategoriesQuerySchema>;
