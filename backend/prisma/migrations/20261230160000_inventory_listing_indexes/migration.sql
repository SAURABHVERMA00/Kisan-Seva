-- Indexes for the public "what is on sale" page. No columns or data change.

-- CreateIndex
CREATE INDEX "inventory_isAvailable_price_idx" ON "inventory"("isAvailable", "price");

-- CreateIndex
CREATE INDEX "inventory_createdAt_idx" ON "inventory"("createdAt");
