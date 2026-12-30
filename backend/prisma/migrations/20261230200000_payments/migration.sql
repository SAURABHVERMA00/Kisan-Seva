-- Payments (Razorpay), refunds and webhook bookkeeping.
--
--   orders ──< payments ──< refunds
--
--   * An order can now have several payment rows (one per attempt), so the
--     unique index on payments.orderId is dropped.
--   * orders gains paymentStatus (UNPAID / PAID / EXPIRED) and paidAt.
--   * payments gains our own reference, the gateway's IDs, currency, refunded
--     amount and a failure reason. transactionId is renamed gatewayPaymentId.
--   * New tables: refunds, payment_webhook_events.
--
-- NOTE: this migration expects the payments table to be empty, because the new
-- required column "paymentReference" has no default. That is the case for every
-- database so far: no earlier step ever wrote a payment row.

-- CreateEnum
CREATE TYPE "OrderPaymentStatus" AS ENUM ('UNPAID', 'PAID', 'EXPIRED');

-- CreateEnum
CREATE TYPE "RefundStatus" AS ENUM ('PENDING', 'PROCESSED', 'FAILED');

-- AlterEnum (rewritten by hand)
-- Prisma generated four "ALTER TYPE ... ADD VALUE" statements here. PostgreSQL
-- refuses to USE a newly added enum value in the same transaction that added
-- it, and this migration needs 'CREATED' as the new column default. So the
-- enum is replaced instead, which is safe inside one transaction and also
-- keeps the values in their natural order.
ALTER TYPE "PaymentStatus" RENAME TO "PaymentStatus_old";
CREATE TYPE "PaymentStatus" AS ENUM ('CREATED', 'PENDING', 'SUCCESS', 'FAILED', 'EXPIRED', 'REFUND_PENDING', 'PARTIALLY_REFUNDED', 'REFUNDED');
ALTER TABLE "payments" ALTER COLUMN "paymentStatus" DROP DEFAULT;
ALTER TABLE "payments" ALTER COLUMN "paymentStatus" TYPE "PaymentStatus" USING ("paymentStatus"::text::"PaymentStatus");
ALTER TABLE "payments" ALTER COLUMN "paymentStatus" SET DEFAULT 'CREATED';
DROP TYPE "PaymentStatus_old";

-- DropIndex
DROP INDEX "payments_orderId_key";

-- RenameColumn (written by hand instead of Prisma's drop-and-add, so nothing is lost)
ALTER TABLE "payments" RENAME COLUMN "transactionId" TO "gatewayPaymentId";
ALTER INDEX "payments_transactionId_key" RENAME TO "payments_gatewayPaymentId_key";

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "paidAt" TIMESTAMP(3),
ADD COLUMN     "paymentStatus" "OrderPaymentStatus" NOT NULL DEFAULT 'UNPAID';

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "amountRefunded" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN     "currency" TEXT NOT NULL DEFAULT 'INR',
ADD COLUMN     "failureReason" TEXT,
ADD COLUMN     "gateway" TEXT NOT NULL DEFAULT 'RAZORPAY',
ADD COLUMN     "gatewayMethod" TEXT,
ADD COLUMN     "gatewayOrderId" TEXT,
ADD COLUMN     "paymentReference" TEXT NOT NULL,
ALTER COLUMN "paymentMethod" SET DEFAULT 'ONLINE';

-- CreateTable
CREATE TABLE "refunds" (
    "id" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "refundReference" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "gatewayRefundId" TEXT,
    "amount" DECIMAL(10,2) NOT NULL,
    "status" "RefundStatus" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT NOT NULL,
    "failureReason" TEXT,
    "requestedById" UUID,
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "refunds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_webhook_events" (
    "id" UUID NOT NULL,
    "gateway" TEXT NOT NULL DEFAULT 'RAZORPAY',
    "eventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "refunds_refundReference_key" ON "refunds"("refundReference");

-- CreateIndex
CREATE UNIQUE INDEX "refunds_gatewayRefundId_key" ON "refunds"("gatewayRefundId");

-- CreateIndex
CREATE INDEX "refunds_status_idx" ON "refunds"("status");

-- CreateIndex
CREATE UNIQUE INDEX "refunds_paymentId_idempotencyKey_key" ON "refunds"("paymentId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "payment_webhook_events_eventId_key" ON "payment_webhook_events"("eventId");

-- CreateIndex
CREATE INDEX "orders_paymentStatus_createdAt_idx" ON "orders"("paymentStatus", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "payments_paymentReference_key" ON "payments"("paymentReference");

-- CreateIndex
CREATE UNIQUE INDEX "payments_gatewayOrderId_key" ON "payments"("gatewayOrderId");

-- CreateIndex
CREATE INDEX "payments_orderId_createdAt_idx" ON "payments"("orderId", "createdAt");

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ─────────────────────────────────────────────────────────────
-- CHECK constraints (added by hand; Prisma cannot describe them)
-- ─────────────────────────────────────────────────────────────

-- A payment can never be refunded for more than was paid.
ALTER TABLE "payments"
  ADD CONSTRAINT "payments_amountRefunded_check" CHECK ("amountRefunded" >= 0 AND "amountRefunded" <= "amount");

-- A refund is always for a positive amount.
ALTER TABLE "refunds"
  ADD CONSTRAINT "refunds_amount_check" CHECK ("amount" > 0);
