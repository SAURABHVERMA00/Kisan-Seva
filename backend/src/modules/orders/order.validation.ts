import { z } from 'zod';
import { OrderStatus, ShopOrderStatus } from '../../generated/prisma/enums';
import { indianMobileSchema, pincodeSchema, uuidSchema } from '../../utils/commonSchemas';
import { paginationQuery } from '../../utils/pagination';

// ── URL parameters ───────────────────────────────────────────

export const orderIdParamsSchema = z.object({ orderId: uuidSchema });

export const shopOrderIdParamsSchema = z.object({ shopOrderId: uuidSchema });

// ── Farmer ───────────────────────────────────────────────────

/**
 * Checkout only asks where to deliver. What is being bought comes from the cart,
 * and every price and total is calculated on the server. Any items, prices,
 * totals, shop IDs or product names sent here are ignored.
 */
export const checkoutSchema = z.object({
  // Optional: the name and phone on the farmer's account are used when left out.
  deliveryName: z.string().trim().min(2).max(100).optional(),
  deliveryPhone: indianMobileSchema.optional(),
  deliveryAddress: z
    .string({ error: 'Delivery address is required' })
    .trim()
    .min(5, 'Delivery address must be at least 5 characters')
    .max(255, 'Delivery address must be at most 255 characters'),
  deliveryCity: z.string({ error: 'City is required' }).trim().min(2, 'City is required').max(100),
  deliveryState: z
    .string({ error: 'State is required' })
    .trim()
    .min(2, 'State is required')
    .max(100),
  deliveryPincode: pincodeSchema,
});

const reason = z
  .string()
  .trim()
  .min(5, 'Reason must be at least 5 characters')
  .max(500, 'Reason must be at most 500 characters');

/** The reason is optional for a farmer, and so is the whole request body. */
export const cancelOrderSchema = z.object({ reason: reason.optional() }).default({});

export const listOrdersQuerySchema = z.object({
  ...paginationQuery,
  status: z.enum(OrderStatus).optional(),
});

// ── Shop owner ───────────────────────────────────────────────

/** PLACED is left out: an order starts there and can never be moved back to it. */
const SETTABLE_STATUSES = [
  ShopOrderStatus.CONFIRMED,
  ShopOrderStatus.PROCESSING,
  ShopOrderStatus.READY_FOR_DISPATCH,
  ShopOrderStatus.SHIPPED,
  ShopOrderStatus.DELIVERED,
  ShopOrderStatus.CANCELLED,
] as const;

export const updateShopOrderStatusSchema = z
  .object({
    status: z.enum(SETTABLE_STATUSES),
    reason: reason.optional(),
  })
  .refine((data) => data.status !== ShopOrderStatus.CANCELLED || data.reason, {
    path: ['reason'],
    message: 'A reason is required when cancelling an order',
  });

export const listShopOrdersQuerySchema = z.object({
  ...paginationQuery,
  shopId: uuidSchema.optional(),
  status: z.enum(ShopOrderStatus).optional(),
});
