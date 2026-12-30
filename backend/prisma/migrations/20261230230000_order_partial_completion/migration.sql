-- Order hardening.
--
-- 1. New order status PARTIALLY_COMPLETED: every part of the order that was not
--    cancelled has been delivered, but at least one part was cancelled. Until
--    now such an order was shown as DELIVERED.
--
--    Adding a value to an enum is safe on a live database: no table is
--    rewritten and existing rows keep their values. PostgreSQL does not allow
--    the new value to be USED in the same transaction that adds it, so the
--    one-time correction of old rows is NOT part of this migration; see
--    README "Order status" for the statement to run afterwards (optional:
--    each order also corrects itself the next time one of its parts changes).
--    An enum value cannot be removed again without recreating the type.
--
-- 2. Order history can no longer be deleted by accident. Deleting an order
--    used to delete its ShopOrders and their items with it (ON DELETE CASCADE).
--    Now the database refuses (RESTRICT), as it already does for payments.
--    The application never deletes orders, so nothing changes in behaviour.

-- AlterEnum
ALTER TYPE "OrderStatus" ADD VALUE 'PARTIALLY_COMPLETED';

-- DropForeignKey
ALTER TABLE "shop_orders" DROP CONSTRAINT "shop_orders_orderId_fkey";

-- DropForeignKey
ALTER TABLE "order_items" DROP CONSTRAINT "order_items_shopOrderId_fkey";

-- AddForeignKey
ALTER TABLE "shop_orders" ADD CONSTRAINT "shop_orders_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_shopOrderId_fkey" FOREIGN KEY ("shopOrderId") REFERENCES "shop_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
