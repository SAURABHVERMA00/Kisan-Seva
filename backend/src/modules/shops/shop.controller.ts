import type { Request, Response } from 'express';
import { getAuthUser } from '../../utils/getAuthUser';
import * as shopService from './shop.service';
import type { DocumentInput, RegisterShopInput, UpdateShopInput } from './shop.types';

/**
 * Owner-facing controllers. Each one reads the request, calls the service
 * and sends the response. The owner's ID always comes from the login token.
 *
 * URL parameters are typed here; validateParams has already checked they are valid IDs.
 */
type ShopParams = { shopId: string };
type DocumentParams = { shopId: string; documentId: string };

export async function registerShop(req: Request, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const shop = await shopService.registerShop(user.id, req.body as RegisterShopInput);

  res.status(201).json({
    success: true,
    message: 'Shop application submitted successfully. It is now awaiting review.',
    data: { shop },
  });
}

export async function getMyShops(req: Request, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const shops = await shopService.getMyShops(user.id);

  res.json({ success: true, message: 'Shops fetched successfully', data: { shops } });
}

export async function getShop(req: Request<ShopParams>, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const shop = await shopService.getShopById(req.params.shopId, user);

  res.json({ success: true, message: 'Shop fetched successfully', data: { shop } });
}

export async function updateShop(req: Request<ShopParams>, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const { shop, requiresReapproval } = await shopService.updateShop(
    req.params.shopId,
    user.id,
    req.body as UpdateShopInput,
  );

  res.json({
    success: true,
    message: requiresReapproval
      ? 'Shop updated. Because key details changed, it must be approved again before it can sell.'
      : 'Shop updated successfully',
    data: { shop, requiresReapproval },
  });
}

export async function resubmitShop(req: Request<ShopParams>, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const shop = await shopService.resubmitShop(req.params.shopId, user.id);

  res.json({
    success: true,
    message: 'Shop application resubmitted. It is now awaiting review.',
    data: { shop },
  });
}

export async function getDocuments(req: Request<ShopParams>, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const documents = await shopService.getShopDocuments(req.params.shopId, user);

  res.json({ success: true, message: 'Documents fetched successfully', data: { documents } });
}

export async function addDocument(req: Request<ShopParams>, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const document = await shopService.addShopDocument(
    req.params.shopId,
    user.id,
    req.body as DocumentInput,
  );

  res.status(201).json({
    success: true,
    message: 'Document added successfully',
    data: { document },
  });
}

export async function deleteDocument(req: Request<DocumentParams>, res: Response): Promise<void> {
  const user = getAuthUser(req);
  await shopService.deleteShopDocument(req.params.shopId, req.params.documentId, user.id);

  res.json({ success: true, message: 'Document removed successfully' });
}
