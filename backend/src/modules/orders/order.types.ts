import type { z } from 'zod';
import type {
  cancelOrderSchema,
  checkoutSchema,
  listOrdersQuerySchema,
  listShopOrdersQuerySchema,
  updateShopOrderStatusSchema,
} from './order.validation';

/** Request shapes, derived from the Zod schemas so they can never drift apart. */
export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type CancelOrderInput = z.infer<typeof cancelOrderSchema>;
export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>;
export type UpdateShopOrderStatusInput = z.infer<typeof updateShopOrderStatusSchema>;
export type ListShopOrdersQuery = z.infer<typeof listShopOrdersQuerySchema>;
