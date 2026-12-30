import { Router } from 'express';
import { UserRole } from '../../generated/prisma/enums';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { validateBody, validateParams } from '../../middleware/validate';
import * as cartController from './cart.controller';
import { addCartItemSchema, cartItemParamsSchema, updateCartItemSchema } from './cart.validation';

/**
 * Cart routes. Mounted at /api/cart in app.ts.
 * The two lines below make every route FARMER-only. There is no cart ID in any
 * URL: the cart is always the one belonging to the logged-in farmer.
 */
export const cartRouter = Router();

cartRouter.use(authenticate);
cartRouter.use(authorize(UserRole.FARMER));

const checkItemId = validateParams(cartItemParamsSchema);

cartRouter.get('/', cartController.getCart);
cartRouter.delete('/', cartController.clearCart);

cartRouter.post('/items', validateBody(addCartItemSchema), cartController.addItem);
cartRouter.patch(
  '/items/:itemId',
  checkItemId,
  validateBody(updateCartItemSchema),
  cartController.updateItem,
);
cartRouter.delete('/items/:itemId', checkItemId, cartController.removeItem);
