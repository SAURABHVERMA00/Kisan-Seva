import { z } from 'zod';
import { uuidSchema } from '../../utils/commonSchemas';

export const cartItemParamsSchema = z.object({ itemId: uuidSchema });

/** How many units of one listing a single cart line may hold. */
const MAX_QUANTITY_PER_ITEM = 10_000;

const quantity = z
  .number({ error: 'Quantity must be a number' })
  .int('Quantity must be a whole number')
  .min(1, 'Quantity must be at least 1')
  .max(MAX_QUANTITY_PER_ITEM, `Quantity cannot be more than ${MAX_QUANTITY_PER_ITEM}`);

/**
 * Only the listing and how many. Price, productId, shopId and the farmer's ID
 * are never accepted: the server works them out. If sent, they are ignored.
 */
export const addCartItemSchema = z.object({
  inventoryId: uuidSchema,
  quantity,
});

/** The new quantity for a line. It replaces the old one (it is not added to it). */
export const updateCartItemSchema = z.object({ quantity });
