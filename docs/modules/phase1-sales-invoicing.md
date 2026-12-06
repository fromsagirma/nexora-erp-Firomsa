# Phase 1 — Customer Sales Invoicing

## 1. Business Workflow & Status Lifecycle
- **Eligible Source:** Only `FULFILLED` Sales Orders can generate a customer invoice (`DRAFT`, `CONFIRMED`, and `CANCELLED` orders are rejected with `422`).
- **Status Lifecycle:**
  - `ISSUED` (assigned immediately on creation)
  - `VOID` (auditable voiding with required `voidReason`, restricted to `Admin` and `Manager`)
  - *Note:* Payment statuses (`PAID`, `PARTIALLY_PAID`) are intentionally excluded until Phase 3.
- **Uniqueness:** At most one active (non-`VOID`) `SalesInvoice` per `SalesOrder` (`uq_active_sales_invoice_per_order` partial unique index). If an invoice is voided, a replacement invoice can be issued.
- **Immutability & Snapshots:** Customer details (`customerName`, `customerEmail`, `customerPhone`, `customerAddress`) and line item details (`productSku`, `productName`, `productUnit`, `quantity`, `unitPrice`, `lineTotal`) are snapshotted at issuance so future master-data edits never mutate historical invoices.
- **Inventory Isolation:** Invoice generation never modifies `StockBalance`, `StockReservation`, `StockMovement`, or `SalesOrder.status`.

## 2. Data Model (`backend/prisma/schema.prisma`)
- `DocumentSequence` (`document_sequences`): Atomic year-scoped counter (`SALES_INVOICE_<YYYY>`) generating sequential `INV-YYYY-00001` numbers via `INSERT ... ON CONFLICT DO UPDATE RETURNING "lastValue"`.
- `SalesInvoice` (`sales_invoices`): References `SalesOrder`, `Customer`, `User` (`createdBy`, `voidedBy`), stores `subtotal`, `total` (`Decimal(18, 2)`), `currency` (`"USD"`), `invoiceDate`, `dueDate`.
- `SalesInvoiceItem` (`sales_invoice_items`): References `SalesInvoice`, `SalesOrderItem`, `Product`.

## 3. API Endpoints
- `GET /api/sales/invoices` (`Admin`, `Manager`, `Sales`): Paginated list with `search`, `status`, `customerId`, `salesOrderId`, `from`, `to`, `sort`.
- `GET /api/sales/invoices/:id` (`Admin`, `Manager`, `Sales`): Invoice detail with items and snapshots.
- `POST /api/sales/orders/:orderId/invoice` (`Admin`, `Manager`, `Sales`): Generate invoice from a `FULFILLED` order (supports `X-Idempotency-Key`, writes `AuditLog` `SALES_INVOICE_CREATED`).
- `POST /api/sales/invoices/:id/void` (`Admin`, `Manager`): Void an `ISSUED` invoice with `{ reason }` (writes `AuditLog` `SALES_INVOICE_VOIDED`).
- `GET /api/sales/invoices/:id/pdf` (`Admin`, `Manager`, `Sales`): Stream A4 PDF generated server-side with `pdfkit` (`Content-Disposition: attachment; filename="INV-....pdf"`).

## 4. Role Permissions
| Permission | Admin | Manager | Sales | Warehouse |
| :--- | :---: | :---: | :---: | :---: |
| `sales.invoices.view` | Yes | Yes | Yes | No |
| `sales.invoices.create` | Yes | Yes | Yes | No |
| `sales.invoices.void` | Yes | Yes | No | No |

## 5. Known Limitations (Phase 1)
- No payment recording, partial payments, or AR aging (deferred to Phase 3).
- No tax/discount engine; `subtotal === total` in `"USD"`.
- Demo Mode (`workflowMode === "demo"`) simulates invoices in-memory and does not generate backend PDFs.
