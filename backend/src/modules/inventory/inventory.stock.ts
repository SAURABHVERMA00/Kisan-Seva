import type { Prisma } from '../../generated/prisma/client';

/**
 * The three stock movements caused by orders. Each one is a single SQL UPDATE
 * that checks its condition and changes the numbers in the same statement.
 *
 * Why not "read the stock, check it in JavaScript, then write"? Because two
 * checkouts running at the same moment would both read "5 left" and both sell 5.
 * A single UPDATE ... WHERE lets PostgreSQL lock the row, so the second checkout
 * waits, sees the first one's result, and fails the WHERE if nothing is left.
 *
 * Always call these inside a transaction, so that if a later step fails,
 * the stock change is undone together with everything else.
 *
 * Life of a unit of stock:
 *
 *   checkout          reservedQuantity += n                      (reserveStock)
 *   order shipped     stockQuantity -= n, reservedQuantity -= n  (deductShippedStock)
 *   order cancelled   reservedQuantity -= n                      (releaseReservedStock)
 *
 * The values in ${...} are sent to PostgreSQL as parameters, never pasted into
 * the SQL text, so they cannot inject SQL.
 */

type Db = Prisma.TransactionClient;

/**
 * Reserves `quantity` units for a new order, but only if that many are still
 * available (stockQuantity - reservedQuantity) and the listing is switched on.
 *
 * Returns the listing's price as it is at this exact moment, or null if the
 * units could not be reserved. Taking the price from the same statement means
 * the order is charged the latest price, not one read a moment earlier.
 */
export async function reserveStock(
  db: Db,
  inventoryId: string,
  quantity: number,
): Promise<Prisma.Decimal | null> {
  const rows = await db.$queryRaw<{ price: Prisma.Decimal }[]>`
    UPDATE "inventory"
    SET "reservedQuantity" = "reservedQuantity" + ${quantity}::int,
        "updatedAt" = NOW() AT TIME ZONE 'UTC'
    WHERE "id" = ${inventoryId}::uuid
      AND "isAvailable" = true
      AND "stockQuantity" - "reservedQuantity" >= ${quantity}::int
    RETURNING "price"`;

  return rows[0]?.price ?? null;
}

/**
 * Gives reserved units back when an order is cancelled before shipping.
 * They become available to other farmers again. Returns false if the listing
 * does not have that many units reserved (which should never happen).
 */
export async function releaseReservedStock(
  db: Db,
  inventoryId: string,
  quantity: number,
): Promise<boolean> {
  const updated = await db.$executeRaw`
    UPDATE "inventory"
    SET "reservedQuantity" = "reservedQuantity" - ${quantity}::int,
        "updatedAt" = NOW() AT TIME ZONE 'UTC'
    WHERE "id" = ${inventoryId}::uuid
      AND "reservedQuantity" >= ${quantity}::int`;

  return updated === 1;
}

/**
 * Removes units from the shop for good when an order ships: they leave both the
 * physical stock and the reserved count. Returns false if the numbers do not
 * allow it (which should never happen).
 */
export async function deductShippedStock(
  db: Db,
  inventoryId: string,
  quantity: number,
): Promise<boolean> {
  const updated = await db.$executeRaw`
    UPDATE "inventory"
    SET "stockQuantity" = "stockQuantity" - ${quantity}::int,
        "reservedQuantity" = "reservedQuantity" - ${quantity}::int,
        "updatedAt" = NOW() AT TIME ZONE 'UTC'
    WHERE "id" = ${inventoryId}::uuid
      AND "reservedQuantity" >= ${quantity}::int
      AND "stockQuantity" >= ${quantity}::int`;

  return updated === 1;
}
