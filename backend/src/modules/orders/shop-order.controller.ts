import type { Request, Response } from 'express';
import { getAuthUser } from '../../utils/getAuthUser';
import type { ListShopOrdersQuery, UpdateShopOrderStatusInput } from './order.types';
import * as shopOrderService from './shop-order.service';

/** Shop-owner order controllers. The owner's ID always comes from the login token. */
type ShopOrderParams = { shopOrderId: string };

export async function listShopOrders(req: Request, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const result = await shopOrderService.listShopOrders(
    user.id,
    res.locals.query as ListShopOrdersQuery,
  );

  res.json({ success: true, message: 'Shop orders fetched successfully', data: result });
}

export async function getShopOrder(req: Request<ShopOrderParams>, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const shopOrder = await shopOrderService.getShopOrder(req.params.shopOrderId, user.id);

  res.json({ success: true, message: 'Shop order fetched successfully', data: { shopOrder } });
}

export async function updateStatus(req: Request<ShopOrderParams>, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const shopOrder = await shopOrderService.updateShopOrderStatus(
    req.params.shopOrderId,
    user.id,
    req.body as UpdateShopOrderStatusInput,
  );

  res.json({
    success: true,
    message: `Order status changed to ${shopOrder.status}`,
    data: { shopOrder },
  });
}
