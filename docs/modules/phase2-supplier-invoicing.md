# Phase 2 — Supplier Invoice Recording & 3-Way Matching

## 1. Business Workflow & 3-Way Matching
- **Eligible Source:** Active `Supplier` and a `PurchaseOrder` belonging to that supplier in status `ORDERED`, `PARTIALLY_RECEIVED`, or `FULLY_RECEIVED` (`DRAFT` and `CANCELLED` POs are rejected with `422`).
- **Three-Way Match Logic (`backend/src/services/supplierInvoice.service.js`):**
  - **Ordered:** `PurchaseOrderItem.quantityOrdered` and `PurchaseOrderItem.unitCost`
  - **Received:** Sum of `PurchaseReceiptItem.quantityReceived` across `COMPLETED` `PurchaseReceipt`s
  - **Invoiced:** Current `quantityInvoiced` + `previouslyInvoicedQty` (sum of non-`VOID` `SupplierInvoiceItem.quantityInvoiced`)
  - **Classification:** `MATCHED`, `QUANTITY_MISMATCH`, `PRICE_MISMATCH`, or `QUANTITY_AND_PRICE_MISMATCH`.
- **Status Lifecycle:**
  - Automatically `MATCHED` or `DISCREPANCY` on creation (discrepancies are flagged, never silently treated as matched).
  - Manager/Admin can review (`APPROVED` or `DISPUTED`) or `VOID` (with required `voidReason`).
- **Duplicate Prevention:** Partial unique index `uq_active_supplier_invoice_number` on `("supplierId", "supplierInvoiceNumber") WHERE "status" <> 'VOID'`.
- **Inventory Isolation:** Recording, reviewing, or voiding supplier invoices never creates `PurchaseReceipt`s or modifies `StockBalance` or `StockMovement`.

## 2. API Endpoints (`/api/purchasing/invoices`)
- `GET /api/purchasing/invoices` (`Admin`, `Manager`)
- `GET /api/purchasing/invoices/:id` (`Admin`, `Manager`)
- `POST /api/purchasing/invoices` (`Admin`, `Manager`, supports `X-Idempotency-Key`)
- `POST /api/purchasing/invoices/:id/review` (`Admin`, `Manager`)
- `POST /api/purchasing/invoices/:id/void` (`Admin`, `Manager`)

## 3. Known Limitations (Phase 2)
- One `PurchaseOrder` per `SupplierInvoice`.
- No supplier payments or AP aging (deferred to Phase 3).
