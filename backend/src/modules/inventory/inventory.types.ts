import type { z } from 'zod';
import type {
  createInventorySchema,
  listListingsQuerySchema,
  listShopInventoryQuerySchema,
  lowStockQuerySchema,
  updateInventorySchema,
} from './inventory.validation';

/** Request shapes, derived from the Zod schemas so they can never drift apart. */
export type CreateInventoryInput = z.infer<typeof createInventorySchema>;
export type UpdateInventoryInput = z.infer<typeof updateInventorySchema>;
export type ListListingsQuery = z.infer<typeof listListingsQuerySchema>;
export type ListShopInventoryQuery = z.infer<typeof listShopInventoryQuerySchema>;
export type LowStockQuery = z.infer<typeof lowStockQuerySchema>;
