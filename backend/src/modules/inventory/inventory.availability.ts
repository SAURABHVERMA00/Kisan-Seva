import type { ShopStatus } from '../../generated/prisma/enums';
import { canShopSell } from '../shops/shop.rules';

/**
 * The rule for "can a farmer buy this inventory item?", for one row that has
 * already been loaded from the database. The inventory module uses it to tell
 * owners whether a listing is on sale; the cart module uses it to check every
 * cart line. (The same rule as a database filter is PURCHASABLE in inventory.service.ts.)
 */

/** The fields the rule needs. Any query that selects these can use the functions below. */
export interface AvailabilityInput {
  isAvailable: boolean;
  stockQuantity: number;
  reservedQuantity: number;
  shop: { status: ShopStatus; owner?: { isActive: boolean } };
  product: { isActive: boolean; category: { isActive: boolean } };
}

/** availableQuantity = stockQuantity - reservedQuantity. Never stored, always calculated. */
export function getAvailableQuantity(row: { stockQuantity: number; reservedQuantity: number }) {
  return row.stockQuantity - row.reservedQuantity;
}

/**
 * Returns why an item cannot be bought, or null if it can.
 * The messages are safe to show to farmers: they never reveal why a shop is not selling.
 */
export function getUnavailableReason(row: AvailabilityInput): string | null {
  if (!canShopSell(row.shop.status) || row.shop.owner?.isActive === false) {
    return 'This shop is not selling at the moment';
  }
  if (!row.product.isActive || !row.product.category.isActive) {
    return 'This product is no longer available';
  }
  if (!row.isAvailable) {
    return 'The shop has taken this item off sale';
  }
  if (getAvailableQuantity(row) <= 0) {
    return 'This item is out of stock';
  }
  return null;
}
