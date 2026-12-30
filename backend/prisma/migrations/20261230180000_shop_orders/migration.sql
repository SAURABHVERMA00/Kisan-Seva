-- Splits each order into one "shop order" per shop:
--
--   orders ──< shop_orders ──< order_items
--
-- order_items now belong to a shop order instead of directly to an order, gain a
-- brand snapshot and a link to the inventory listing, and lose their own status
-- (the status now lives on the shop order).
--
-- NOTE: this migration expects the order_items table to be empty, because the two
-- new required columns have no default. That is the case for every database that
-- has not yet had a working checkout (checkout is introduced together with this
-- migration).

-- CreateEnum
CREATE TYPE "ShopOrderStatus" AS ENUM ('PLACED', 'CONFIRMED', 'PROCESSING', 'READY_FOR_DISPATCH', 'SHIPPED', 'DELIVERED', 'CANCELLED');

-- DropForeignKey
ALTER TABLE "order_items" DROP CONSTRAINT "order_items_orderId_fkey";

-- DropForeignKey
ALTER TABLE "order_items" DROP CONSTRAINT "order_items_shopId_fkey";

-- DropIndex
DROP INDEX "order_items_orderId_idx";

-- DropIndex
DROP INDEX "order_items_shopId_status_idx";

-- AlterTable
ALTER TABLE "order_items" DROP COLUMN "orderId",
DROP COLUMN "shopId",
DROP COLUMN "status",
ADD COLUMN     "inventoryId" UUID,
ADD COLUMN     "productBrand" TEXT NOT NULL,
ADD COLUMN     "shopOrderId" UUID NOT NULL;

-- CreateTable
CREATE TABLE "shop_orders" (
    "id" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "shopId" UUID NOT NULL,
    "shopName" TEXT NOT NULL,
    "shopCity" TEXT NOT NULL,
    "shopState" TEXT NOT NULL,
    "subtotal" DECIMAL(10,2) NOT NULL,
    "status" "ShopOrderStatus" NOT NULL DEFAULT 'PLACED',
    "cancellationReason" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shop_orders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "shop_orders_shopId_status_idx" ON "shop_orders"("shopId", "status");

-- CreateIndex
CREATE INDEX "shop_orders_shopId_createdAt_idx" ON "shop_orders"("shopId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "shop_orders_orderId_shopId_key" ON "shop_orders"("orderId", "shopId");

-- CreateIndex
CREATE INDEX "order_items_shopOrderId_idx" ON "order_items"("shopOrderId");

-- CreateIndex
CREATE INDEX "order_items_inventoryId_idx" ON "order_items"("inventoryId");

-- AddForeignKey
ALTER TABLE "shop_orders" ADD CONSTRAINT "shop_orders_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shop_orders" ADD CONSTRAINT "shop_orders_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "shops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_shopOrderId_fkey" FOREIGN KEY ("shopOrderId") REFERENCES "shop_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_inventoryId_fkey" FOREIGN KEY ("inventoryId") REFERENCES "inventory"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- CHECK constraint (added by hand, like the ones in the first migration).
-- Money amounts can never be negative.
ALTER TABLE "shop_orders"
  ADD CONSTRAINT "shop_orders_subtotal_check" CHECK ("subtotal" >= 0);
