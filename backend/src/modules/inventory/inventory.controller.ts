import type { Request, Response } from 'express';
import { getAuthUser } from '../../utils/getAuthUser';
import * as inventoryService from './inventory.service';
import type {
  CreateInventoryInput,
  ListListingsQuery,
  ListShopInventoryQuery,
  LowStockQuery,
  UpdateInventoryInput,
} from './inventory.types';

type InventoryParams = { inventoryId: string };
type ShopParams = { shopId: string };

// ── Public ───────────────────────────────────────────────────

export async function listListings(_req: Request, res: Response): Promise<void> {
  const result = await inventoryService.listPurchasableListings(
    res.locals.query as ListListingsQuery,
  );

  res.json({ success: true, message: 'Listings fetched successfully', data: result });
}

// ── Shop owner / Super Admin ─────────────────────────────────

export async function createInventory(req: Request, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const inventory = await inventoryService.createInventory(user, req.body as CreateInventoryInput);

  res.status(201).json({
    success: true,
    message: 'Inventory created successfully',
    data: { inventory },
  });
}

export async function listShopInventory(req: Request<ShopParams>, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const result = await inventoryService.listShopInventory(
    req.params.shopId,
    user,
    res.locals.query as ListShopInventoryQuery,
  );

  res.json({ success: true, message: 'Inventory fetched successfully', data: result });
}

export async function listLowStock(req: Request<ShopParams>, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const result = await inventoryService.listLowStock(
    req.params.shopId,
    user,
    res.locals.query as LowStockQuery,
  );

  res.json({ success: true, message: 'Low-stock inventory fetched successfully', data: result });
}

export async function getInventoryItem(
  req: Request<InventoryParams>,
  res: Response,
): Promise<void> {
  const user = getAuthUser(req);
  const inventory = await inventoryService.getInventoryItem(req.params.inventoryId, user);

  res.json({ success: true, message: 'Inventory item fetched successfully', data: { inventory } });
}

export async function updateInventory(req: Request<InventoryParams>, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const inventory = await inventoryService.updateInventory(
    req.params.inventoryId,
    user,
    req.body as UpdateInventoryInput,
  );

  res.json({ success: true, message: 'Inventory updated successfully', data: { inventory } });
}

export async function removeInventory(req: Request<InventoryParams>, res: Response): Promise<void> {
  const user = getAuthUser(req);
  const { deleted, inventory } = await inventoryService.removeInventory(
    req.params.inventoryId,
    user,
  );

  res.json({
    success: true,
    message: deleted
      ? 'Inventory item removed successfully'
      : 'This product has past orders at this shop, so the listing was kept and marked unavailable',
    data: { deleted, inventory },
  });
}
