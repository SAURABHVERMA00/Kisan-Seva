-- Catalog additions:
--   categories.isActive  lets a Super Admin hide a category without deleting it
--   products.imageUrl    optional link to a product photo
--   two indexes          for sorting the catalog by name and by newest first

-- AlterTable
ALTER TABLE "categories" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "products" ADD COLUMN "imageUrl" TEXT;

-- CreateIndex
CREATE INDEX "products_name_idx" ON "products"("name");

-- CreateIndex
CREATE INDEX "products_createdAt_idx" ON "products"("createdAt");
