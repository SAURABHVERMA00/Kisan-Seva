import type { Request, Response } from 'express';
import { getAuthUser } from '../../utils/getAuthUser';
import * as adminService from './shop.admin.service';
import type { ListShopsQuery, ReasonInput, VerifyDocumentInput } from './shop.types';

/** Super Admin controllers. The admin's ID always comes from the login token. */
type ShopParams = { shopId: string };
type DocumentParams = { shopId: string; documentId: string };

export async function listShops(_req: Request, res: Response): Promise<void> {
  // Cleaned query values (defaults applied, numbers converted) from validateQuery.
  const query = res.locals.query as ListShopsQuery;
  const { shops, pagination } = await adminService.listShops(query);

  res.json({
    success: true,
    message: 'Shops fetched successfully',
    data: { shops, pagination },
  });
}

export async function getShop(req: Request<ShopParams>, res: Response): Promise<void> {
  const shop = await adminService.getShopDetails(req.params.shopId);

  res.json({ success: true, message: 'Shop fetched successfully', data: { shop } });
}

export async function startReview(req: Request<ShopParams>, res: Response): Promise<void> {
  const admin = getAuthUser(req);
  const shop = await adminService.startReview(req.params.shopId, admin.id);

  res.json({ success: true, message: 'Shop marked as under review', data: { shop } });
}

export async function approveShop(req: Request<ShopParams>, res: Response): Promise<void> {
  const admin = getAuthUser(req);
  const { shop, ownerPromoted } = await adminService.approveShop(req.params.shopId, admin.id);

  res.json({
    success: true,
    message: ownerPromoted
      ? 'Shop approved. The owner now has the SHOP_OWNER role.'
      : 'Shop approved successfully',
    data: { shop, ownerPromoted },
  });
}

export async function rejectShop(req: Request<ShopParams>, res: Response): Promise<void> {
  const admin = getAuthUser(req);
  const { reason } = req.body as ReasonInput;
  const shop = await adminService.rejectShop(req.params.shopId, admin.id, reason);

  res.json({ success: true, message: 'Shop application rejected', data: { shop } });
}

export async function suspendShop(req: Request<ShopParams>, res: Response): Promise<void> {
  const admin = getAuthUser(req);
  const { reason } = req.body as ReasonInput;
  const shop = await adminService.suspendShop(req.params.shopId, admin.id, reason);

  res.json({ success: true, message: 'Shop suspended. It can no longer sell.', data: { shop } });
}

export async function reactivateShop(req: Request<ShopParams>, res: Response): Promise<void> {
  const admin = getAuthUser(req);
  const shop = await adminService.reactivateShop(req.params.shopId, admin.id);

  res.json({ success: true, message: 'Shop reactivated successfully', data: { shop } });
}

export async function verifyDocument(req: Request<DocumentParams>, res: Response): Promise<void> {
  const document = await adminService.verifyDocument(
    req.params.shopId,
    req.params.documentId,
    req.body as VerifyDocumentInput,
  );

  res.json({ success: true, message: 'Document updated successfully', data: { document } });
}
