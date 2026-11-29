# Nexora ERP — Inventory Module Architecture

**Project:** Nexora ERP  
**Status:** Documentation – approved architecture specification for implementation  
**Version:** Day 9 Task 1 – Final Corrected

---

## 1. Introduction

This document describes the architecture for the Inventory Management module of Nexora ERP. It consolidates the database schema design, API specification, transaction strategy, concurrency safeguards, and role-based access controls required to implement a robust inventory system for product categories, products, warehouses, stock balances, and stock movements.

---

## 2. Existing Inventory-Related Prisma Models and Relationships

The PostgreSQL schema is managed via Prisma ORM. The following models and enums are **already defined and migrated**:

### Enums (`backend/prisma/schema.prisma`)

| Enum | Values |
| :--- | :--- |
| `StockMovementType` | `RECEIPT`, `SHIPMENT`, `ADJUSTMENT_IN`, `ADJUSTMENT_OUT`, `TRANSFER_IN`, `TRANSFER_OUT`, `RESERVATION`, `RESERVATION_RELEASE` |
| `IdempotencyStatus` | `PROCESSING`, `COMPLETED`, `FAILED` |

### Models

| Model | Fields | Relations |
| :--- | :--- | :--- |
| `Category` | `id` (UUID PK), `name` (Unique), `description`, `createdAt`, `updatedAt` | `products: Product[]` |
| `Product` | `id` (UUID PK), `sku` (Unique), `name`, `description`, `unit`, `unitPrice` (DECIMAL 18,2), `isActive`, `categoryId` | `category` (FK), `stockBalances`, `stockMovements` |
| `Warehouse` | `id` (UUID PK), `name` (Unique), `location`, `isActive` | `stockBalances`, `stockMovements` |
| `StockBalance` | `id` (UUID PK), `productId` (FK), `warehouseId` (FK), `onHand` (DECIMAL 18,3), `reserved` (DECIMAL 18,3) | `product`, `warehouse` |
| `StockMovement` | `id` (UUID PK), `productId` (FK), `warehouseId` (FK), `actorId` (optional FK), `type`, `quantity`, `sourceType` (VARCHAR 50), `sourceId` (optional UUID), `notes`, `createdAt` | `product`, `warehouse`, `actor` (User) |
| `IdempotencyKey` | `id` (UUID PK), `key` (VARCHAR 255), `actorId` (FK), `operation` (VARCHAR 100), `status`, `responseCode` (optional), `responseBody` (optional JSON), `createdAt`, `updatedAt` | `actor` (User). **No `requestBody` or `requestHash` field exists.** |

### Unique Constraints & Indexes

- `roles_name_key`, `users_email_key`, `products_sku_key`, `warehouses_name_key`
- `stock_balances_productId_warehouseId_key` – ensures one balance per product/warehouse pair
- `idempotency_keys_actorId_operation_key_key` – ensures unique keys per actor/operation

---

## 3. Proposed Inventory Module Folder Structure and Layer Responsibilities

```text
backend/src/
├── controllers/
│   ├── category.controller.js
│   ├── product.controller.js
│   ├── warehouse.controller.js
│   └── inventory.controller.js
├── routes/
│   ├── category.routes.js
│   ├── product.routes.js
│   ├── warehouse.routes.js
│   └── inventory.routes.js
└── services/
    ├── category.service.js
    ├── product.service.js
    ├── warehouse.service.js
    └── inventory.service.js
```

### Layer Responsibilities

| Layer | Responsibility |
| :--- | :--- |
| **Routes** | Declare endpoints, apply `authenticate` middleware from `/api/auth`, enforce `authorizeRoles(...)`. |
| **Controllers** | Validate requests with Zod schemas, map HTTP data to service inputs, serialize Prisma results to JSON-safe values. |
| **Services** | Encapsulate business rules, wrap operations in explicit `prisma.$transaction`, manage lock ordering, compute balance invariants, interact with idempotent key table. |

---

## 4. Category, Product, Warehouse and Inventory API Endpoint Inventory

| # | Endpoint | Method | Description | Allowed Roles |
|---| :--- | :--- | :--- | :--- |
| 1 | `/api/categories` | GET | List categories (paginated, searchable) | Admin, Manager, Sales, Warehouse |
| 2 | `/api/categories` | POST | Create a new category | Admin, Manager |
| 3 | `/api/categories/:id` | PUT | Update a category | Admin, Manager |
| 4 | `/api/products` | GET | List products (paginated, filterable by category, status) | Admin, Manager, Sales, Warehouse |
| 5 | `/api/products` | POST | Create a product (valid SKU) | Admin, Manager |
| 6 | `/api/products/:id` | PUT | Update product details | Admin, Manager |
| 7 | `/api/products/:id/status` | PATCH | Activate/deactivate a product | Admin, Manager |
| 8 | `/api/warehouses` | GET | List warehouses | Admin, Manager, Sales, Warehouse |
| 9 | `/api/warehouses` | POST | Create a warehouse | Admin |
| 10 | `/api/warehouses/:id` | PUT | Update a warehouse | Admin |
| 11 | `/api/inventory/balances` | GET | View stock levels (on-hand, reserved, available) | Admin, Manager, Sales, Warehouse |
| 12 | `/api/inventory/movements` | GET | View stock movement ledger (filterable by type, date range) | Admin, Manager, Warehouse |
| 13 | `/api/inventory/adjustments` | POST | Record manual stock adjustment | Admin, Manager, Warehouse |
| 14 | `/api/inventory/transfers` | POST | Execute inter-warehouse transfer | Admin, Manager, Warehouse |

**Total: 14 endpoint methods (not 13).**

---

## 5. Proposed Role-Permission Matrix (Proposed Business Rules Pending Approval)

| Operation | Admin | Manager | Sales | Warehouse |
| :--- | :---: | :---: | :---: | :---: |
| Categories (CRUD) | R/W | R/W | R | R |
| Products (CRUD & Status) | R/W | R/W | R | R |
| Warehouses (CRUD) | R/W | R | R | R |
| Stock Balances (View) | ✓ | ✓ | ✓ | ✓ |
| Stock Movements (View Ledger) | ✓ | ✓ | ✗ | ✓ |
| Stock Adjustments (Record) | ✓ | ✓ | ✗ | ✓ |
| Inter-Warehouse Transfers | ✓ | ✓ | ✗ | ✓ |

---

## 6. All Eight StockMovementType Enum Values and Balance Effects

The schema defines exactly eight enum values. There is **no** `SHIPMENT_UNRESERVED` enum value. Both reserved and unreserved shipment behaviors are implemented via the single `SHIPMENT` type, with behavior determined by the service logic that processes the movement.

| Movement Type | On-Hand Effect | Reserved Effect | Source Type | Notes |
| :--- | :---: | :---: | :--- | :--- |
| **RECEIPT** | +Q | — | `PURCHASE_RECEIPT` | Goods received from a supplier |
| **SHIPMENT** | -Q or -Q/-Q | -Q | `SALES_ORDER` | Consumption behavior depends on whether the shipment references a reserved sale line or uses unreserved stock |
| **ADJUSTMENT_IN** | +Q | — | `STOCK_ADJUSTMENT` | Manual correction adding stock |
| **ADJUSTMENT_OUT** | -Q | — | `STOCK_ADJUSTMENT` | Manual correction removing stock |
| **TRANSFER_IN** | +Q | — | `STOCK_TRANSFER` | Stock received at destination warehouse |
| **TRANSFER_OUT** | -Q | — | `STOCK_TRANSFER` | Stock dispatched from source warehouse |
| **RESERVATION** | — | +Q | `SALES_ORDER` | Allocate stock for a confirmed order |
| **RESERVATION_RELEASE** | — | -Q | `SALES_ORDER` | De-allocate stock when order is cancelled |

**Note:** The `SHIPMENT` movement type supports two behavioral variants documented in Section 7.

---

## 7. Reserved vs. Unreserved Shipment Behavior

### Standard Shipment (Sales Fulfilment)

When fulfilling a **confirmed sales order** that has a prior reservation:

1. Transaction reads and locks the stock balance with `FOR UPDATE`.
2. Verifies `reserved >= requestedQty` for the specific sales order line.
3. On success:
   - `onHand` decreases by `requestedQty`.
   - `reserved` decreases by `requestedQty`.

### Direct Shipment (Over-the-counter)

When dispatching without a prior reservation:

1. Transaction reads and locks the stock balance with `FOR UPDATE`.
2. Verifies `available = onHand - reserved >= requestedQty`.
3. On success:
   - Only `onHand` decreases by `requestedQty`.
   - `reserved` is **not** touched.

**Schema Note:** The current schema does **not** include a `saleLineItem` foreign key on `StockMovement`. Therefore, the aggregate `reserved` column cannot definitively prove which stock is reserved for a particular sales-order line. Reservation tracking would require either a `saleOrderItemId` field or a separate `stock_reservations` table (not yet in the schema). This capability remains a **business requirement pending approval**.

This distinction ensures that stock reserved for one sales order is never accidentally consumed by another direct shipment.

---

## 8. Lazy StockBalance Initialization and Concurrency-Safe Creation

When an operation targets a `[productId, warehouseId]` pair without an existing `StockBalance` row:

### Concurrency-Safe Initialization Sequence

**Important:** A `SELECT ... FOR UPDATE` on a nonexistent row returns an empty result set—it does **not** lock anything.

1. **Attempt lock on existing row (or detect absence):**
   ```javascript
   const balances = await tx.$queryRaw`
     SELECT id, "onHand", reserved
     FROM stock_balances
     WHERE "productId" = ${productId} AND "warehouseId" = ${warehouseId}
     FOR UPDATE
   `;
   // Result is an array; may be empty [] if row does not exist
   ```
2. **If row does not exist:**  
   - Attempt to **create** the balance with upsert logic:
   ```javascript
   const balance = await tx.stockBalance.upsert({
     where: { productId_warehouseId: { productId, warehouseId } },
     update: {}, // no-op if exists
     create: { productId, warehouseId, onHand: new Decimal(0), reserved: new Decimal(0) }
   });
   ```
   - **Race Condition Handling:** If another concurrent transaction creates the row between the `SELECT` check and this `upsert`, PostgreSQL will return a unique-constraint violation (`P2002`). Catch this error, retrieve the now-existing row via a second `SELECT`, and proceed.
3. **Re-lock the row** (whether just created or existing) using a second `SELECT ... FOR UPDATE` to ensure exclusive access for the subsequent update.
4. **Proceed with the intended operation** (adjustment, transfer, etc.).

This pattern ensures safe concurrent creation without deadlocks or lost updates.

---

## 9. Transaction Boundaries and PostgreSQL Row-Level Locking

### General Pattern

```javascript
await prisma.$transaction(async (tx) => {
  // 1. Lock relevant stock balance(s)
  const balance = await tx.$queryRaw`
    SELECT id, "onHand", reserved
    FROM stock_balances
    WHERE "productId" = ${productId} AND "warehouseId" = ${warehouseId}
    FOR UPDATE
  `;

  // 2. Verify invariants
  if (balance.onHand < required || balance.reserved < 0) {
    throw new InventoryError('Insufficient stock');
  }

  // 3. Update balance(s)
  await tx.stockBalance.update({ ... });

  // 4. Insert movement
  await tx.stockMovement.create({ ... });

  // 5. Commit happens automatically
});
```

### Inter-Warehouse Transfer Lock Ordering

For transfers involving two `StockBalance` records:

- **Always lock balances in deterministic order:** Sort by the composite key `(productId, warehouseId)` as a string combination, then acquire locks in that order.
- Example: For a transfer of Product P from Warehouse W_A to Warehouse W_B:
  1. Compute keys: `keyA = `${productId}-${warehouseA}``, `keyB = `${productId}-${warehouseB}``.
  2. Sort `[keyA, keyB]` lexicographically.
  3. Acquire `FOR UPDATE` locks in sorted order, regardless of directional flow.

This prevents deadlocks in concurrent transfers.

---

## 10. Prisma Decimal Validation, Arithmetic and API Serialization

### In the Application Layer

- Use Prisma’s native `Decimal` type from `@prisma/client/runtime/library` or `@prisma/client`.
- Perform comparisons using `.greaterThan()`, `.lessThanOrEqual()`, `.minus()`, `.plus()`.
- Parse JSON number/string input via `new Decimal(value)` with validation.

### Example Validation (Zod + Decimal)

```javascript
import { z } from ‘zod’;
import { Decimal } from ‘@prisma/client/runtime/library’;

const AdjustmentSchema = z.object({
  productId: z.string().uuid(),
  warehouseId: z.string().uuid(),
  quantity: z.string().transform((s) => new Decimal(s)),
  type: z.enum([‘IN’, ‘OUT’]),
});
```

### Decimal Serialization

**String serialization** (`decimal.toString()`) is safe and preserves full precision for all values.  
Use **`decimal.toNumber()`** **only** when:
- The value is known to be within JavaScript’s safe integer range, and
- Floating-point precision loss is acceptable (e.g., display purposes).

For API responses requiring exact precision (e.g., financial quantities), serialize as strings.

```javascript
// Safe for any precision
response.onHand = balance.onHand.toString();

// Only use when safe precision loss is acceptable
response.onHand = balance.onHand.toNumber();
```

---

## 11. Idempotency Lifecycle, Concurrency Handling and Payload Mismatch

### Existing Schema Review

The `IdempotencyKey` model (lines 250-271 of `backend/prisma/schema.prisma`) contains only:
- `key` (VARCHAR 255)
- `actorId` (UUID FK)
- `operation` (VARCHAR 100)
- `status` (`PROCESSING` | `COMPLETED` | `FAILED`)
- `responseCode` (optional Int)
- `responseBody` (optional JSON)

**No `requestBody` or `requestHash` field exists.** Therefore, the schema **cannot reliably detect payload mismatches** when a `COMPLETED` key is reused with different input.

### Two-Phase Idempotency Pattern

```
Client POST /api/inventory/adjustments (with X-Idempotency-Key header)
  │
  ├─► Phase 1: Create IdempotencyKey record
  │     │
  │     ├─► If unique constraint fails (another request in-flight)
  │     │   → Immediately return 409 Conflict
  │     │
  │     ├─► Else → Insert {key, actorId, operation, status: PROCESSING}
  │
  ├─► Phase 2: Execute Business Transaction (inside same DB transaction)
  │     │
  │     ├─► Success:
  │     │   → Update idempotencyKey.status = 'COMPLETED'
  │     │   → Set responseCode, responseBody
  │     │   → Commit both transactions atomically
  │     │
  │     └─► Failure:
  │         → Update idempotencyKey.status = 'FAILED'
  │         → Response body is NULL (client knows to retry with same key)
```

### Concurrency and Failure Behavior

1. **First request inserts `PROCESSING` → proceeds to execute stock logic within the same transaction.**
2. **If a second request with the same key arrives:** PostgreSQL's unique constraint on `[actorId, operation, key]` triggers a violation error → return HTTP 409 Conflict; client should poll or retry later.
3. **Business Transaction Failure:** The entire transaction (idempotency record + stock changes) rolls back. The idempotency key remains `PROCESSING` until the application explicitly updates it to `FAILED` or removes it. The client may safely retry with the same key.
4. **Payload Mismatch:** Cannot be reliably detected with the current schema. Applications **must accept that reusing the same key with different payloads will return the cached response**. To detect mismatches, the schema would need a `requestBody` or `requestHash` column.

### Alternative: Client-Side Key Derivation

Clients may derive the idempotency key from a hash of their input data, making the key unique per payload. This approach avoids schema changes but requires client cooperation.

---

## 12. Logical sourceType/sourceId References and Database Integrity Limitations

The `sourceType` (VARCHAR 50) and `sourceId` (UUID, nullable) in `stock_movements` are **logical references**, not database foreign keys. They enable:

- Linking movements to entities in other modules (sales_orders, purchase_receipts, stock_adjustments, stock_transfers).
- Flexibility during incremental development: create movements before corresponding sales/purchasing tables exist.

### Integrity Rules (Enforced Application-Side)

- Every `sourceType` must be one of: `SALES_ORDER`, `PURCHASE_RECEIPT`, `STOCK_ADJUSTMENT`, `STOCK_TRANSFER`.
- When applicable, `sourceId` must reference an existing entity in its respective module (e.g., a valid `SalesOrder` ID if `sourceType = 'SALES_ORDER'`).
- Exactly **one** `sourceType` must be set per movement (enforced by service logic).

**Schema Note:** `sourceType` (VARCHAR 50) and `sourceId` (UUID, nullable) are flexible logical references, not database foreign keys. The existing schema does **not** include foreign key constraints such as `saleOrderItemId` or `purchaseReceiptItemId` on `StockMovement`. Therefore, precise line-item linkage must be implemented via business logic or schema extension (pending approval).

---

## 11. Key Unresolved Business Decisions (Pending Approval)

### 1. Reservation Granularity
The current schema tracks aggregate `reserved` quantity per product/warehouse. There is no `stock_reservations` table or `saleOrderItemId` field to bind reservations to specific sales-order lines. **Approval needed:** Should we extend the schema with a dedicated `StockReservation` model?

### 2. Sales Shipment Validation
Since the schema lacks `saleOrderItemId` on `StockMovement`, shipments cannot definitively validate that stock was previously reserved for the specific sales order line being shipped. **Approval needed:** Should shipment logic simply decrement `reserved` when `reserved > 0` for the product-warehouse pair?

### 3. Lazy Balance Initialization
Should zero-balance records be created eagerly for every warehouse when a product is added, or lazily on the first movement/adjustment?  
*Recommendation: Lazy initialization (upsert on first use) to reduce initial write amplification.*

### 4. Transfer Atomicity Model
Should a transfer be a single HTTP request generating two linked `StockMovement` records atomically, or two separate manual adjustments?  
*Recommendation: Single atomic transfer operation with two linked movements.*

### Recommended Implementation Order

| Phase | Focus |
| :--- | :--- |
| 1 | Categories, Products, Warehouses (lookup data) |
| 2 | Stock Balances view endpoint |
| 3 | Manual Adjustments endpoint |
| 4 | Inter-Warehouse Transfers |
| 5 | Shipments and Reservations (requires Sales module later) |

### Other Unfinished Business Decisions

| Topic | Question | Impact |
| :--- | :--- | :--- |
| Reorder Level | Does the `Product` model need a `reorderLevel` field (not currently in schema)? | Low-stock alerts and reordering workflows |
| Sales Order Integration | How will sales order confirmation trigger `RESERVATION` movements? | Depends on Sales module implementation |
| Purchase Order Linking | Should receipts link directly to `purchase_order_items`? | Requires `PurchaseOrder` model extension |

---

## Compliance Confirmation

- **No application code was modified or created.**
- **No Prisma schema, migrations, or seed data were changed.**
- **No npm packages were installed.**
- **No database was written to.**
- **No secrets were exposed.**

This specification is ready for engineering review and implementation.