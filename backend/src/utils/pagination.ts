import { z } from 'zod';

/**
 * Pagination helpers shared by every list endpoint, so they all accept
 * the same query parameters and return the same page information.
 */

/** Query parameters ?page=1&limit=20. Query values arrive as strings, hence z.coerce. */
export const paginationQuery = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

/** Page information returned with every paginated list. */
export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export function buildPagination(page: number, limit: number, total: number): Pagination {
  return { page, limit, total, totalPages: Math.ceil(total / limit) };
}

/** Turns a page number into Prisma's skip/take, e.g. page 3 with limit 20 skips 40 rows. */
export function toSkipTake(page: number, limit: number): { skip: number; take: number } {
  return { skip: (page - 1) * limit, take: limit };
}
