import { prisma } from '../../config/prisma';
import { Prisma } from '../../generated/prisma/client';
import { AppError } from '../../utils/AppError';
import { getAvailableQuantity, getUnavailableReason } from '../inventory/inventory.availability';
import type { AddCartItemInput, UpdateCartItemInput } from './cart.types';
import { CartItemStatus } from './cart.types';

/**
 * Cart logic. Things to keep in mind:
 *
 *   - A cart belongs to one farmer. The farmer's ID always comes from the login token.
 *   - A cart line points at an INVENTORY item (one product at one shop), not at a
 *     product. So the same product from two shops is two separate lines.
 *   - A cart stores only "which listing" and "how many". It stores no prices and
 *     reserves no stock. Prices and stock are read fresh every time, and will be
 *     checked again at checkout.
 */

// ── What we read from the database ───────────────────────────

/** A listing as the cart needs it: price, stock figures, and what decides availability. */
const inventorySelect = {
  id: true,
  price: true,
  stockQuantity: true,
  reservedQuantity: true,
  isAvailable: true,
  product: {
    select: {
      id: true,
      name: true,
      brand: true,
      unit: true,
      imageUrl: true,
      isActive: true,
      category: { select: { id: true, name: true, isActive: true } },
    },
  },
  shop: {
    select: {
      id: true,
      shopName: true,
      city: true,
      state: true,
      status: true,
      owner: { select: { isActive: true } },
    },
  },
} satisfies Prisma.InventorySelect;

const cartItemSelect = {
  id: true,
  quantity: true,
  createdAt: true,
  updatedAt: true,
  inventory: { select: inventorySelect },
} satisfies Prisma.CartItemSelect;

type CartItemRow = Prisma.CartItemGetPayload<{ select: typeof cartItemSelect }>;

const CART_ITEM_NOT_FOUND = 'Cart item not found';

// ── Turning database rows into the API response ──────────────

/** Works out the current state of one line: can it be bought in this quantity right now? */
function checkLine(row: CartItemRow): { status: CartItemStatus; issue: string | null } {
  const unavailableReason = getUnavailableReason(row.inventory);
  if (unavailableReason) {
    return { status: CartItemStatus.UNAVAILABLE, issue: unavailableReason };
  }

  const available = getAvailableQuantity(row.inventory);
  if (row.quantity > available) {
    return {
      status: CartItemStatus.INSUFFICIENT_STOCK,
      issue: `Only ${available} available, but your cart has ${row.quantity}`,
    };
  }

  return { status: CartItemStatus.AVAILABLE, issue: null };
}

/**
 * Builds the cart response from the stored lines and the CURRENT price and stock.
 * Nothing is changed here: if stock has dropped, the line is flagged, not adjusted.
 */
function buildCartView(rows: CartItemRow[]) {
  // Decimal arithmetic, so money is never rounded by floating point.
  let totalAmount = new Prisma.Decimal(0);
  let orderableAmount = new Prisma.Decimal(0);
  let totalItems = 0;

  const items = rows.map((row) => {
    const { inventory } = row;
    const { status, issue } = checkLine(row);
    const subtotal = inventory.price.mul(row.quantity);

    totalAmount = totalAmount.add(subtotal);
    if (status === CartItemStatus.AVAILABLE) {
      orderableAmount = orderableAmount.add(subtotal);
    }
    totalItems += row.quantity;

    return {
      id: row.id,
      inventoryId: inventory.id,
      productName: inventory.product.name,
      shopName: inventory.shop.shopName,
      quantity: row.quantity,
      // Today's price at this shop. It is not locked in until an order is placed.
      unitPrice: inventory.price.toFixed(2),
      subtotal: subtotal.toFixed(2),
      // Never negative, even for a listing that has been switched off.
      availableQuantity: Math.max(getAvailableQuantity(inventory), 0),
      status,
      issue,
      product: {
        id: inventory.product.id,
        name: inventory.product.name,
        brand: inventory.product.brand,
        unit: inventory.product.unit,
        imageUrl: inventory.product.imageUrl,
        category: { id: inventory.product.category.id, name: inventory.product.category.name },
      },
      // Each line keeps its own shop, so a cart can hold items from many shops.
      shop: {
        id: inventory.shop.id,
        shopName: inventory.shop.shopName,
        city: inventory.shop.city,
        state: inventory.shop.state,
      },
      addedAt: row.createdAt,
    };
  });

  const hasIssues = items.some((item) => item.status !== CartItemStatus.AVAILABLE);

  return {
    items,
    // Number of lines, and number of units across all lines.
    itemCount: items.length,
    totalItems,
    shopCount: new Set(items.map((item) => item.shop.id)).size,
    // Sum of every line at today's prices, including lines that currently have an issue.
    totalAmount: totalAmount.toFixed(2),
    // Sum of only the lines that can be ordered right now (status AVAILABLE).
    // Equal to totalAmount when hasIssues is false.
    orderableAmount: orderableAmount.toFixed(2),
    // True if any line is UNAVAILABLE or INSUFFICIENT_STOCK. Fix those before checking out.
    hasIssues,
  };
}

// ── Reading ──────────────────────────────────────────────────

/** The farmer's cart with fresh prices and stock. An empty cart if they have none yet. */
export async function getCart(userId: string) {
  const rows = await prisma.cartItem.findMany({
    // Filtering through the cart's owner means one farmer can never read another's lines.
    where: { cart: { userId } },
    select: cartItemSelect,
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  return buildCartView(rows);
}

// ── Writing ──────────────────────────────────────────────────

/** Loads a line only if it is in this farmer's cart. Otherwise 404, as if it did not exist. */
async function findOwnCartItem(itemId: string, userId: string) {
  const row = await prisma.cartItem.findFirst({
    where: { id: itemId, cart: { userId } },
    select: cartItemSelect,
  });
  if (!row) {
    throw new AppError(404, CART_ITEM_NOT_FOUND);
  }
  return row;
}

/**
 * Adds a listing to the cart. If it is already there, the quantities are added
 * together (2 in the cart + 3 requested = 5); a second line is never created.
 * Returns the updated cart and whether a new line was created.
 */
export async function addItem(userId: string, input: AddCartItemInput) {
  const created = await prisma.$transaction(async (tx) => {
    const inventory = await tx.inventory.findUnique({
      where: { id: input.inventoryId },
      select: inventorySelect,
    });
    if (!inventory) {
      throw new AppError(404, 'This item does not exist');
    }

    const unavailableReason = getUnavailableReason(inventory);
    if (unavailableReason) {
      throw new AppError(409, unavailableReason);
    }

    // The farmer's cart is created the first time they add something.
    const cart = await tx.cart.upsert({
      where: { userId },
      create: { userId },
      update: {},
      select: { id: true },
    });

    const existing = await tx.cartItem.findUnique({
      where: { cartId_inventoryId: { cartId: cart.id, inventoryId: inventory.id } },
      select: { quantity: true },
    });
    const alreadyInCart = existing?.quantity ?? 0;
    const newQuantity = alreadyInCart + input.quantity;

    const available = getAvailableQuantity(inventory);
    if (newQuantity > available) {
      throw new AppError(
        409,
        alreadyInCart > 0
          ? `Only ${available} available. You already have ${alreadyInCart} in your cart, so you can add at most ${Math.max(available - alreadyInCart, 0)} more.`
          : `Only ${available} available`,
      );
    }

    // The unique (cartId, inventoryId) constraint guarantees one line per listing.
    await tx.cartItem.upsert({
      where: { cartId_inventoryId: { cartId: cart.id, inventoryId: inventory.id } },
      create: { cartId: cart.id, inventoryId: inventory.id, quantity: input.quantity },
      update: { quantity: { increment: input.quantity } },
    });

    return existing === null;
  });

  return { created, cart: await getCart(userId) };
}

/** Sets a line's quantity to a new value, after checking today's stock. */
export async function updateItemQuantity(
  itemId: string,
  userId: string,
  input: UpdateCartItemInput,
) {
  const row = await findOwnCartItem(itemId, userId);

  const unavailableReason = getUnavailableReason(row.inventory);
  if (unavailableReason) {
    throw new AppError(409, `${unavailableReason}. Remove it from your cart.`);
  }

  const available = getAvailableQuantity(row.inventory);
  if (input.quantity > available) {
    throw new AppError(409, `Only ${available} available`);
  }

  // Only the quantity can change. The line keeps pointing at the same listing.
  await prisma.cartItem.update({ where: { id: row.id }, data: { quantity: input.quantity } });
  return getCart(userId);
}

export async function removeItem(itemId: string, userId: string) {
  // Matching on the cart's owner as well means only the owner's own line can be deleted.
  const { count } = await prisma.cartItem.deleteMany({
    where: { id: itemId, cart: { userId } },
  });
  if (count === 0) {
    throw new AppError(404, CART_ITEM_NOT_FOUND);
  }
  return getCart(userId);
}

/** Removes every line from this farmer's cart. Other farmers' carts are untouched. */
export async function clearCart(userId: string) {
  await prisma.cartItem.deleteMany({ where: { cart: { userId } } });
  return getCart(userId);
}
