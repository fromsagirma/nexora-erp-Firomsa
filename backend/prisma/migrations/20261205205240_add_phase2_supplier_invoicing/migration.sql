-- CreateEnum
CREATE TYPE "SupplierInvoiceStatus" AS ENUM ('MATCHED', 'DISCREPANCY', 'APPROVED', 'DISPUTED', 'VOID');

-- CreateEnum
CREATE TYPE "ThreeWayMatchResult" AS ENUM ('MATCHED', 'QUANTITY_MISMATCH', 'PRICE_MISMATCH', 'QUANTITY_AND_PRICE_MISMATCH');

-- CreateTable
CREATE TABLE "supplier_invoices" (
    "id" UUID NOT NULL,
    "internalNumber" VARCHAR(40) NOT NULL,
    "supplierInvoiceNumber" VARCHAR(80) NOT NULL,
    "supplierId" UUID NOT NULL,
    "purchaseOrderId" UUID NOT NULL,
    "createdById" UUID NOT NULL,
    "reviewedById" UUID,
    "voidedById" UUID,
    "status" "SupplierInvoiceStatus" NOT NULL DEFAULT 'MATCHED',
    "matchStatus" "ThreeWayMatchResult" NOT NULL DEFAULT 'MATCHED',
    "invoiceDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
    "subtotal" DECIMAL(18,2) NOT NULL,
    "total" DECIMAL(18,2) NOT NULL,
    "notes" VARCHAR(500),
    "reviewNotes" VARCHAR(500),
    "reviewedAt" TIMESTAMP(3),
    "voidReason" VARCHAR(500),
    "voidedAt" TIMESTAMP(3),
    "supplierName" VARCHAR(150) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "supplier_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supplier_invoice_items" (
    "id" UUID NOT NULL,
    "supplierInvoiceId" UUID NOT NULL,
    "purchaseOrderItemId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "productSku" VARCHAR(80) NOT NULL,
    "productName" VARCHAR(150) NOT NULL,
    "productUnit" VARCHAR(30) NOT NULL,
    "quantityInvoiced" DECIMAL(18,3) NOT NULL,
    "unitCost" DECIMAL(18,2) NOT NULL,
    "lineTotal" DECIMAL(18,2) NOT NULL,
    "orderedQtySnapshot" DECIMAL(18,3) NOT NULL,
    "receivedQtySnapshot" DECIMAL(18,3) NOT NULL,
    "previouslyInvoicedSnapshot" DECIMAL(18,3) NOT NULL,
    "poUnitCostSnapshot" DECIMAL(18,2) NOT NULL,
    "lineMatchStatus" "ThreeWayMatchResult" NOT NULL DEFAULT 'MATCHED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "supplier_invoice_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "supplier_invoices_internalNumber_key" ON "supplier_invoices"("internalNumber");

-- CreateIndex
CREATE INDEX "supplier_invoices_supplierId_idx" ON "supplier_invoices"("supplierId");

-- CreateIndex
CREATE INDEX "supplier_invoices_purchaseOrderId_idx" ON "supplier_invoices"("purchaseOrderId");

-- CreateIndex
CREATE INDEX "supplier_invoices_status_idx" ON "supplier_invoices"("status");

-- CreateIndex
CREATE INDEX "supplier_invoices_matchStatus_idx" ON "supplier_invoices"("matchStatus");

-- CreateIndex
CREATE INDEX "supplier_invoices_invoiceDate_idx" ON "supplier_invoices"("invoiceDate");

-- CreateIndex
CREATE INDEX "supplier_invoices_dueDate_idx" ON "supplier_invoices"("dueDate");

-- CreateIndex
CREATE INDEX "supplier_invoice_items_supplierInvoiceId_idx" ON "supplier_invoice_items"("supplierInvoiceId");

-- CreateIndex
CREATE INDEX "supplier_invoice_items_purchaseOrderItemId_idx" ON "supplier_invoice_items"("purchaseOrderItemId");

-- CreateIndex
CREATE INDEX "supplier_invoice_items_productId_idx" ON "supplier_invoice_items"("productId");

-- AddForeignKey
ALTER TABLE "supplier_invoices" ADD CONSTRAINT "supplier_invoices_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_invoices" ADD CONSTRAINT "supplier_invoices_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "purchase_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_invoices" ADD CONSTRAINT "supplier_invoices_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_invoices" ADD CONSTRAINT "supplier_invoices_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_invoices" ADD CONSTRAINT "supplier_invoices_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_invoice_items" ADD CONSTRAINT "supplier_invoice_items_supplierInvoiceId_fkey" FOREIGN KEY ("supplierInvoiceId") REFERENCES "supplier_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_invoice_items" ADD CONSTRAINT "supplier_invoice_items_purchaseOrderItemId_fkey" FOREIGN KEY ("purchaseOrderItemId") REFERENCES "purchase_order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_invoice_items" ADD CONSTRAINT "supplier_invoice_items_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Partial unique index: prevent duplicate non-VOID supplier invoice numbers per supplier
CREATE UNIQUE INDEX "uq_active_supplier_invoice_number" ON "supplier_invoices"("supplierId", "supplierInvoiceNumber") WHERE "status" <> 'VOID';

-- Grant least-privilege app access if nexora_app role exists
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nexora_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "supplier_invoices" TO nexora_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "supplier_invoice_items" TO nexora_app;
  END IF;
END $$;
