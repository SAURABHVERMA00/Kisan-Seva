import type { z } from 'zod';
import type { addCartItemSchema, updateCartItemSchema } from './cart.validation';

/** Request shapes, derived from the Zod schemas so they can never drift apart. */
export type AddCartItemInput = z.infer<typeof addCartItemSchema>;
export type UpdateCartItemInput = z.infer<typeof updateCartItemSchema>;

/**
 * The state of one cart line, checked again every time the cart is read:
 *   AVAILABLE          - can be bought in the requested quantity
 *   INSUFFICIENT_STOCK - on sale, but fewer units are left than the cart asks for
 *   UNAVAILABLE        - cannot be bought at all right now
 */
export const CartItemStatus = {
  AVAILABLE: 'AVAILABLE',
  INSUFFICIENT_STOCK: 'INSUFFICIENT_STOCK',
  UNAVAILABLE: 'UNAVAILABLE',
} as const;

export type CartItemStatus = (typeof CartItemStatus)[keyof typeof CartItemStatus];
