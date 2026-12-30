import { z } from 'zod';
import { booleanQuerySchema, uuidSchema } from '../../utils/commonSchemas';
import { paginationQuery } from '../../utils/pagination';

// ── URL parameters ───────────────────────────────────────────

export const inventoryIdParamsSchema = z.object({ inventoryId: uuidSchema });

export const shopIdParamsSchema = z.object({ shopId: uuidSchema });

// ── Fields ───────────────────────────────────────────────────

const MAX_QUANTITY = 1_000_000;

/**
 * A price in rupees. Accepts 270, 270.5 or "270.50".
 * It is kept as text and handed to the database's Decimal column unchanged,
 * so no floating-point rounding can creep in.
 */
const price = z
  .union([z.number(), z.string().trim()], { error: 'Price is required' })
  .transform((value) => String(value))
  .pipe(
    z
      .string()
      .regex(/^\d{1,8}(\.\d{1,2})?$/, 'Price must be a number with at most 2 decimal places')
      .refine((value) => Number(value) > 0, 'Price must be greater than 0'),
  );

const stockQuantity = z
  .number({ error: 'Stock quantity must be a number' })
  .int('Stock quantity must be a whole number')
  .min(0, 'Stock quantity cannot be negative')
  .max(MAX_QUANTITY, `Stock quantity cannot be more than ${MAX_QUANTITY}`);

const lowStockThreshold = z
  .number({ error: 'Low-stock threshold must be a number' })
  .int('Low-stock threshold must be a whole number')
  .min(0, 'Low-stock threshold cannot be negative')
  .max(MAX_QUANTITY, `Low-stock threshold cannot be more than ${MAX_QUANTITY}`);

// ── Request bodies ───────────────────────────────────────────

/**
 * Note what is missing: reservedQuantity, isAvailable and availableQuantity.
 * The server controls those; if a client sends them they are ignored.
 */
export const createInventorySchema = z.object({
  shopId: uuidSchema,
  productId: uuidSchema,
  price,
  stockQuantity,
  // Optional: the database default (10) applies when it is left out.
  lowStockThreshold: lowStockThreshold.optional(),
});

/** Every field is optional, but at least one must be sent. reservedQuantity cannot be changed. */
export const updateInventorySchema = z
  .object({
    price,
    stockQuantity,
    lowStockThreshold,
    isAvailable: z.boolean({ error: 'isAvailable must be true or false' }),
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, 'Send at least one field to update');

// ── Query strings ────────────────────────────────────────────

const search = z.string().trim().min(1).max(100).optional();
const queryPrice = z.coerce.number().min(0, 'Price cannot be negative').max(99_999_999);

/** Query string for the public GET /api/inventory. */
export const listListingsQuerySchema = z
  .object({
    ...paginationQuery,
    // Matches product name or brand.
    search,
    categoryId: uuidSchema.optional(),
    shopId: uuidSchema.optional(),
    city: z.string().trim().min(1).max(100).optional(),
    minPrice: queryPrice.optional(),
    maxPrice: queryPrice.optional(),
    sortBy: z.enum(['price', 'createdAt']).default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  })
  .refine(
    (query) =>
      query.minPrice === undefined ||
      query.maxPrice === undefined ||
      query.minPrice <= query.maxPrice,
    { path: ['minPrice'], message: 'minPrice cannot be greater than maxPrice' },
  );

/** Query string for GET /api/inventory/shop/:shopId. */
export const listShopInventoryQuerySchema = z.object({
  ...paginationQuery,
  search,
  categoryId: uuidSchema.optional(),
  // true = only listings farmers can buy right now; false = only those they cannot.
  available: booleanQuerySchema.optional(),
});

/** Query string for GET /api/inventory/shop/:shopId/low-stock. */
export const lowStockQuerySchema = z.object({ ...paginationQuery });
