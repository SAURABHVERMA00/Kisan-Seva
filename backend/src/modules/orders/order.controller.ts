import type { Request, Response } from 'express';
import { getAuthUser } from '../../utils/getAuthUser';
import * as orderService from './order.service';
import type { CancelOrderInput, CheckoutInput, ListOrdersQuery } from './order.types';

/** Farmer-facing order controllers. The user's ID always comes from the login token. */
type OrderParams = { orderId: string };

export async function checkout(req: Request, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const order = await orderService.checkout(user.id, req.body as CheckoutInput);

  res.status(201).json({ success: true, message: 'Order placed successfully', data: { order } });
}

export async function listOrders(req: Request, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const result = await orderService.listOrders(user.id, res.locals.query as ListOrdersQuery);

  res.json({ success: true, message: 'Orders fetched successfully', data: result });
}

export async function getOrder(req: Request<OrderParams>, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const order = await orderService.getOrder(req.params.orderId, user.id);

  res.json({ success: true, message: 'Order fetched successfully', data: { order } });
}

export async function cancelOrder(req: Request<OrderParams>, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const result = await orderService.cancelOrder(
    req.params.orderId,
    user.id,
    req.body as CancelOrderInput,
  );

  res.json({
    success: true,
    message:
      result.notCancelled.length === 0
        ? 'Order cancelled successfully'
        : 'The parts of your order that had not shipped were cancelled. The parts already shipped or delivered were not.',
    data: result,
  });
}
