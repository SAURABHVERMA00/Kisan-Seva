import { Router } from 'express';
import { UserRole } from '../../generated/prisma/enums';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate';
import * as inventoryController from './inventory.controller';
import {
  createInventorySchema,
  inventoryIdParamsSchema,
  listListingsQuerySchema,
  listShopInventoryQuerySchema,
  lowStockQuerySchema,
  shopIdParamsSchema,
  updateInventorySchema,
} from './inventory.validation';

/**
 * Inventory routes. Mounted at /api/inventory in app.ts.
 *
 * Who may call what:
 *   - GET /            is public, like the catalog: anyone can see what is on sale.
 *   - POST /           is for SHOP_OWNERs only.
 *   - everything else  is for SHOP_OWNERs and SUPER_ADMINs.
 * The role check only opens the door. Whether a shop owner owns the particular
 * shop or item is checked in inventory.service.ts on every request.
 */
export const inventoryRouter = Router();

const managers = authorize(UserRole.SHOP_OWNER, UserRole.SUPER_ADMIN);
const checkShopId = validateParams(shopIdParamsSchema);
const checkInventoryId = validateParams(inventoryIdParamsSchema);

// Public: no token needed.
inventoryRouter.get('/', validateQuery(listListingsQuerySchema), inventoryController.listListings);

// Every route below needs a valid token.
inventoryRouter.use(authenticate);

inventoryRouter.post(
  '/',
  authorize(UserRole.SHOP_OWNER),
  validateBody(createInventorySchema),
  inventoryController.createInventory,
);

// '/shop/...' paths must come before '/:inventoryId', or "shop" would be read as an ID.
inventoryRouter.get(
  '/shop/:shopId',
  managers,
  checkShopId,
  validateQuery(listShopInventoryQuerySchema),
  inventoryController.listShopInventory,
);
inventoryRouter.get(
  '/shop/:shopId/low-stock',
  managers,
  checkShopId,
  validateQuery(lowStockQuerySchema),
  inventoryController.listLowStock,
);

inventoryRouter.get(
  '/:inventoryId',
  managers,
  checkInventoryId,
  inventoryController.getInventoryItem,
);
inventoryRouter.patch(
  '/:inventoryId',
  managers,
  checkInventoryId,
  validateBody(updateInventorySchema),
  inventoryController.updateInventory,
);
inventoryRouter.delete(
  '/:inventoryId',
  managers,
  checkInventoryId,
  inventoryController.removeInventory,
);
