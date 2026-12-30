import { prisma } from '../../config/prisma';
import { Prisma } from '../../generated/prisma/client';
import { UserRole } from '../../generated/prisma/enums';
import { AppError } from '../../utils/AppError';
import { checkLowStock } from '../notifications/notification.events';
import type { AuthUser } from '../../utils/getAuthUser';
import { buildPagination, toSkipTake } from '../../utils/pagination';
import { VISIBLE_PRODUCT } from '../products/product.service';
import { canShopSell, SELLING_SHOP } from '../shops/shop.rules';
import { getUnavailableReason } from './inventory.availability';
import type {
  CreateInventoryInput,
  ListListingsQuery,
  ListShopInventoryQuery,
  LowStockQuery,
  UpdateInventoryInput,
} from './inventory.types';

/**
 * Shop-wise inventory. One Inventory row means "this shop sells this catalog
 * product at this price and has this much stock".
 *
 * Three numbers describe stock:
 *   stockQuantity     - units physically in the shop (set by the owner)
 *   reservedQuantity  - units promised to orders in progress (set only by the server)
 *   availableQuantity - stockQuantity - reservedQuantity (never stored, always calculated)
 */

// ── What we read from the database ───────────────────────────

/** Everything a shop owner or Super Admin sees. */
const managerSelect = {
  id: true,
  shopId: true,
  productId: true,
  price: true,
  stockQuantity: true,
  reservedQuantity: true,
  lowStockThreshold: true,
  isAvailable: true,
  createdAt: true,
  updatedAt: true,
  product: {
    select: {
      id: true,
      name: true,
      brand: true,
      description: true,
      composition: true,
      unit: true,
      imageUrl: true,
      isActive: true,
      category: { select: { id: true, name: true, isActive: true } },
    },
  },
  shop: {
    select: { id: true, ownerId: true, shopName: true, status: true, city: true, state: true },
  },
} satisfies Prisma.InventorySelect;

/**
 * What the public sees. No owner details, and no stockQuantity, reservedQuantity
 * or lowStockThreshold: farmers only need to know how many they can buy.
 */
const publicSelect = {
  id: true,
  price: true,
  stockQuantity: true,
  reservedQuantity: true,
  createdAt: true,
  product: {
    select: {
      id: true,
      name: true,
      brand: true,
      description: true,
      composition: true,
      unit: true,
      imageUrl: true,
      category: { select: { id: true, name: true } },
    },
  },
  shop: {
    select: { id: true, shopName: true, address: true, city: true, state: true, pincode: true },
  },
} satisfies Prisma.InventorySelect;

type ManagerRow = Prisma.InventoryGetPayload<{ select: typeof managerSelect }>;
type PublicRow = Prisma.InventoryGetPayload<{ select: typeof publicSelect }>;

// ── The availability rule ────────────────────────────────────

/**
 * The single definition of "a farmer can buy this listing", as a database filter.
 * All four conditions must hold; the isAvailable flag alone is never enough.
 */
const PURCHASABLE = {
  // 1. The owner has not switched the listing off.
  isAvailable: true,
  // 2. Something is left to sell: stockQuantity > reservedQuantity.
  stockQuantity: { gt: prisma.inventory.fields.reservedQuantity },
  // 3. The shop is approved (not pending, rejected, suspended or inactive).
  shop: SELLING_SHOP,
  // 4. The product and its category are active in the central catalog.
  product: VISIBLE_PRODUCT,
} satisfies Prisma.InventoryWhereInput;

/** The same rule for one row already loaded from the database. */
function isPurchasable(row: ManagerRow): boolean {
  return getUnavailableReason(row) === null;
}

// ── Turning database rows into API responses ─────────────────

/** Adds the calculated fields and removes the owner's ID from the shop. */
function toManagerView(row: ManagerRow) {
  const availableQuantity = row.stockQuantity - row.reservedQuantity;
  const { ownerId: _ownerId, ...shop } = row.shop;

  return {
    id: row.id,
    shopId: row.shopId,
    productId: row.productId,
    // Always two decimals, as text: "270.00". Text avoids floating-point surprises.
    price: row.price.toFixed(2),
    stockQuantity: row.stockQuantity,
    reservedQuantity: row.reservedQuantity,
    availableQuantity,
    lowStockThreshold: row.lowStockThreshold,
    isLowStock: availableQuantity <= row.lowStockThreshold,
    isAvailable: row.isAvailable,
    isPurchasable: isPurchasable(row),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    product: row.product,
    shop,
  };
}

function toPublicView(row: PublicRow) {
  return {
    id: row.id,
    price: row.price.toFixed(2),
    availableQuantity: row.stockQuantity - row.reservedQuantity,
    product: row.product,
    shop: row.shop,
    createdAt: row.createdAt,
  };
}

// ── Access checks ────────────────────────────────────────────

const SHOP_NOT_FOUND = 'Shop not found';
const INVENTORY_NOT_FOUND = 'Inventory item not found';

function isAdmin(user: AuthUser): boolean {
  return user.role === UserRole.SUPER_ADMIN;
}

/**
 * Loads a shop for someone who wants to manage its inventory.
 * Allowed for the shop's owner and for Super Admins. Anyone else gets the same
 * 404 as for a shop that does not exist, so shop IDs cannot be probed.
 * The shopId in a request is never trusted until it has passed this check.
 */
async function findManagedShop(shopId: string, user: AuthUser) {
  const shop = await prisma.shop.findUnique({
    where: { id: shopId },
    select: { id: true, ownerId: true, shopName: true, status: true },
  });
  if (!shop || (shop.ownerId !== user.id && !isAdmin(user))) {
    throw new AppError(404, SHOP_NOT_FOUND);
  }
  return shop;
}

/** Loads one inventory item, with the same owner-or-admin rule. */
async function findManagedInventory(inventoryId: string, user: AuthUser) {
  const row = await prisma.inventory.findUnique({
    where: { id: inventoryId },
    select: managerSelect,
  });
  if (!row || (row.shop.ownerId !== user.id && !isAdmin(user))) {
    throw new AppError(404, INVENTORY_NOT_FOUND);
  }
  return row;
}

// ── Public browsing ──────────────────────────────────────────

/** Paginated listings farmers can buy right now, across all shops. */
export async function listPurchasableListings(query: ListListingsQuery) {
  const { page, limit, search, categoryId, shopId, city, minPrice, maxPrice, sortBy, sortOrder } =
    query;

  const where: Prisma.InventoryWhereInput = {
    ...PURCHASABLE,
    ...(shopId ? { shopId } : {}),
    ...(minPrice !== undefined || maxPrice !== undefined
      ? { price: { gte: minPrice, lte: maxPrice } }
      : {}),
    shop: {
      ...SELLING_SHOP,
      ...(city ? { city: { equals: city, mode: 'insensitive' } } : {}),
    },
    product: {
      ...VISIBLE_PRODUCT,
      ...(categoryId ? { categoryId } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { brand: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
  };

  const [total, rows] = await prisma.$transaction([
    prisma.inventory.count({ where }),
    prisma.inventory.findMany({
      where,
      select: publicSelect,
      // The id is a tie-breaker so listings with the same price keep a stable order.
      orderBy: [{ [sortBy]: sortOrder }, { id: 'asc' }],
      ...toSkipTake(page, limit),
    }),
  ]);

  return { listings: rows.map(toPublicView), pagination: buildPagination(page, limit, total) };
}

// ── Reading (owner / Super Admin) ────────────────────────────

/** A shop's whole inventory, including items that are not currently on sale. */
export async function listShopInventory(
  shopId: string,
  user: AuthUser,
  query: ListShopInventoryQuery,
) {
  const shop = await findManagedShop(shopId, user);
  const { page, limit, search, categoryId, available } = query;

  const where: Prisma.InventoryWhereInput = {
    shopId: shop.id,
    product: {
      ...(categoryId ? { categoryId } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { brand: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    // available=true keeps what farmers can buy; available=false keeps everything else.
    ...(available === true ? { AND: [PURCHASABLE] } : {}),
    ...(available === false ? { NOT: PURCHASABLE } : {}),
  };

  const [total, rows] = await prisma.$transaction([
    prisma.inventory.count({ where }),
    prisma.inventory.findMany({
      where,
      select: managerSelect,
      orderBy: [{ product: { name: 'asc' } }, { id: 'asc' }],
      ...toSkipTake(page, limit),
    }),
  ]);

  return { inventory: rows.map(toManagerView), pagination: buildPagination(page, limit, total) };
}

/**
 * Items whose available stock is at or below their low-stock threshold,
 * emptiest first.
 *
 * Prisma's query builder cannot compare "stock minus reserved" with another column,
 * so this one query is written in SQL. The values in ${...} are sent to PostgreSQL
 * as parameters, never pasted into the SQL text, so they cannot inject SQL.
 */
export async function listLowStock(shopId: string, user: AuthUser, query: LowStockQuery) {
  const shop = await findManagedShop(shopId, user);
  const { page, limit } = query;
  const { skip, take } = toSkipTake(page, limit);

  const [counted, ids] = await prisma.$transaction([
    prisma.$queryRaw<{ total: number }[]>`
      SELECT COUNT(*)::int AS "total"
      FROM "inventory"
      WHERE "shopId" = ${shop.id}::uuid
        AND "stockQuantity" - "reservedQuantity" <= "lowStockThreshold"`,
    prisma.$queryRaw<{ id: string }[]>`
      SELECT "id"
      FROM "inventory"
      WHERE "shopId" = ${shop.id}::uuid
        AND "stockQuantity" - "reservedQuantity" <= "lowStockThreshold"
      ORDER BY "stockQuantity" - "reservedQuantity" ASC, "id" ASC
      LIMIT ${take} OFFSET ${skip}`,
  ]);
  const total = counted[0]?.total ?? 0;

  // Load the full rows for this page, then put them back in the SQL query's order.
  const rows = await prisma.inventory.findMany({
    where: { id: { in: ids.map((row) => row.id) } },
    select: managerSelect,
  });
  const byId = new Map(rows.map((row) => [row.id, row]));
  const inventory = ids.flatMap(({ id }) => {
    const row = byId.get(id);
    return row ? [toManagerView(row)] : [];
  });

  return { inventory, pagination: buildPagination(page, limit, total) };
}

export async function getInventoryItem(inventoryId: string, user: AuthUser) {
  return toManagerView(await findManagedInventory(inventoryId, user));
}

// ── Writing ──────────────────────────────────────────────────

const DUPLICATE_LISTING =
  'This shop already lists this product. Update the existing inventory item instead.';

/** Adds a catalog product to one of the owner's approved shops. */
export async function createInventory(user: AuthUser, input: CreateInventoryInput) {
  // 1. The shop must belong to the logged-in owner. Admins do not add stock for shops.
  const shop = await prisma.shop.findFirst({
    where: { id: input.shopId, ownerId: user.id },
    select: { id: true, status: true },
  });
  if (!shop) {
    throw new AppError(404, SHOP_NOT_FOUND);
  }

  // 2. Only approved shops can sell.
  if (!canShopSell(shop.status)) {
    throw new AppError(
      409,
      `This shop cannot add inventory because its status is ${shop.status}. Only APPROVED shops can sell.`,
    );
  }

  // 3. The product must be in the catalog and active.
  const product = await prisma.product.findFirst({
    where: { id: input.productId, ...VISIBLE_PRODUCT },
    select: { id: true },
  });
  if (!product) {
    throw new AppError(400, 'The selected product does not exist or is not active in the catalog');
  }

  // 4. One listing per product per shop.
  const existing = await prisma.inventory.findUnique({
    where: { shopId_productId: { shopId: shop.id, productId: product.id } },
    select: { id: true },
  });
  if (existing) {
    throw new AppError(409, DUPLICATE_LISTING);
  }

  try {
    const row = await prisma.inventory.create({
      data: {
        shopId: shop.id,
        productId: product.id,
        price: input.price,
        stockQuantity: input.stockQuantity,
        lowStockThreshold: input.lowStockThreshold,
        // Never taken from the request: a new listing has nothing reserved and is switched on.
        reservedQuantity: 0,
        isAvailable: true,
      },
      select: managerSelect,
    });
    // A listing can start out at or below its own threshold.
    await checkLowStock(row.id);
    return toManagerView(row);
  } catch (err) {
    // Two identical requests at once: the unique (shopId, productId) constraint catches it.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError(409, DUPLICATE_LISTING);
    }
    throw err;
  }
}

/** Changes price, stock, threshold or the on/off switch of one listing. */
export async function updateInventory(
  inventoryId: string,
  user: AuthUser,
  input: UpdateInventoryInput,
) {
  const current = await findManagedInventory(inventoryId, user);

  // Owners can only manage stock while their shop is approved.
  // Super Admins may correct inventory whatever the shop's status.
  if (!isAdmin(user) && !canShopSell(current.shop.status)) {
    throw new AppError(
      409,
      `Inventory cannot be changed because the shop's status is ${current.shop.status}`,
    );
  }

  const stockTooLow = (reserved: number) =>
    new AppError(
      409,
      `Stock cannot be set below ${reserved}, because ${reserved} unit(s) are reserved for orders in progress`,
    );

  if (input.stockQuantity !== undefined && input.stockQuantity < current.reservedQuantity) {
    throw stockTooLow(current.reservedQuantity);
  }

  // The reserved quantity may have risen since we read it (an order placed this instant).
  // So the rule is repeated inside the UPDATE itself: it only matches while it still holds.
  const { count } = await prisma.inventory.updateMany({
    where: {
      id: inventoryId,
      ...(input.stockQuantity !== undefined
        ? { reservedQuantity: { lte: input.stockQuantity } }
        : {}),
    },
    data: input,
  });

  const updated = await findManagedInventory(inventoryId, user);
  if (count === 0) {
    throw stockTooLow(updated.reservedQuantity);
  }
  // Stock, threshold or the on/off switch may have changed: alert, or re-arm the alert.
  await checkLowStock(inventoryId);
  return toManagerView(updated);
}

/**
 * Removes a listing from a shop.
 *
 *   - Units reserved for orders in progress -> refused.
 *   - The shop has sold this product before -> kept and switched off (isAvailable = false),
 *     so the shop's history stays complete.
 *   - Otherwise -> deleted. Any cart lines pointing at it are removed with it.
 *
 * Past orders are safe either way: order items keep their own copy of the
 * product name, unit and price.
 */
export async function removeInventory(inventoryId: string, user: AuthUser) {
  const current = await findManagedInventory(inventoryId, user);

  return prisma.$transaction(async (tx) => {
    if (current.reservedQuantity > 0) {
      throw new AppError(
        409,
        `This listing cannot be removed while ${current.reservedQuantity} unit(s) are reserved for orders in progress. ` +
          'Set isAvailable to false to stop new sales.',
      );
    }

    const pastSale = await tx.orderItem.findFirst({
      where: { productId: current.productId, shopOrder: { shopId: current.shopId } },
      select: { id: true },
    });

    if (pastSale) {
      const row = await tx.inventory.update({
        where: { id: inventoryId },
        data: { isAvailable: false },
        select: managerSelect,
      });
      return { deleted: false, inventory: toManagerView(row) };
    }

    // Deleting only succeeds if nothing was reserved in the meantime.
    const { count } = await tx.inventory.deleteMany({
      where: { id: inventoryId, reservedQuantity: 0 },
    });
    if (count === 0) {
      throw new AppError(409, 'This listing changed in the meantime. Reload and try again.');
    }
    return { deleted: true, inventory: null };
  });
}
