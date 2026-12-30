-- Adds a dedicated column for the reason a shop was suspended, so it is not
-- mixed up with the reason an application was rejected.

-- AlterTable
ALTER TABLE "shops" ADD COLUMN "suspensionReason" TEXT;
