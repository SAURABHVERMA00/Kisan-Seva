import type { Request, Response } from 'express';
import { getAuthUser } from '../../utils/getAuthUser';
import * as cartService from './cart.service';
import type { AddCartItemInput, UpdateCartItemInput } from './cart.types';

/**
 * Cart controllers. Every response carries the whole, freshly calculated cart,
 * so a client can redraw the cart after any action without a second request.
 */
type ItemParams = { itemId: string };

export async function getCart(req: Request, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const cart = await cartService.getCart(user.id);

  res.json({ success: true, message: 'Cart retrieved successfully', data: cart });
}

export async function addItem(req: Request, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const { created, cart } = await cartService.addItem(user.id, req.body as AddCartItemInput);

  // 201 when a new line was created, 200 when an existing line's quantity went up.
  res.status(created ? 201 : 200).json({
    success: true,
    message: created
      ? 'Item added to cart successfully'
      : 'Item is already in your cart, so its quantity was increased',
    data: cart,
  });
}

export async function updateItem(req: Request<ItemParams>, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const cart = await cartService.updateItemQuantity(
    req.params.itemId,
    user.id,
    req.body as UpdateCartItemInput,
  );

  res.json({ success: true, message: 'Cart item updated successfully', data: cart });
}

export async function removeItem(req: Request<ItemParams>, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const cart = await cartService.removeItem(req.params.itemId, user.id);

  res.json({ success: true, message: 'Item removed from cart successfully', data: cart });
}

export async function clearCart(req: Request, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const cart = await cartService.clearCart(user.id);

  res.json({ success: true, message: 'Cart cleared successfully', data: cart });
}
