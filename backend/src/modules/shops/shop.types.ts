import type { z } from 'zod';
import type {
  documentSchema,
  listShopsQuerySchema,
  reasonSchema,
  registerShopSchema,
  updateShopSchema,
  verifyDocumentSchema,
} from './shop.validation';

/** Request shapes, derived from the Zod schemas so they can never drift apart. */
export type RegisterShopInput = z.infer<typeof registerShopSchema>;
export type UpdateShopInput = z.infer<typeof updateShopSchema>;
export type DocumentInput = z.infer<typeof documentSchema>;
export type ReasonInput = z.infer<typeof reasonSchema>;
export type VerifyDocumentInput = z.infer<typeof verifyDocumentSchema>;
export type ListShopsQuery = z.infer<typeof listShopsQuerySchema>;

/** Page information returned with every paginated list. */
export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
