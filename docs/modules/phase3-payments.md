# Phase 3 — Basic Payment Recording & Invoice Settlement

## 1. Scope & Safety Rules
- Manual payment recording only (`CASH`, `BANK_TRANSFER`, `CHEQUE`, `MOBILE_MONEY`, `CARD`, `OTHER`) — no payment gateways, bank APIs, or general-ledger accounting.
- Separate `CustomerPayment` (`CPAY-YYYY-00001`) and `SupplierPayment` (`SPAY-YYYY-00001`) tables with strict `onDelete: Restrict` FKs.
- Parent invoice row locked (`SELECT ... FOR UPDATE`) inside `prisma.$transaction`; `amountPaid` and `status` (`PARTIALLY_PAID` / `PAID`) recalculated atomically on the backend.
- Overpayments (`amount > outstanding`) rejected with `422`; zero/negative amounts rejected with `400`.
- `VOID` blocked (`409`) on invoices with `amountPaid > 0`; active payments must be reversed (`REVERSED` with required `reversalReason`) first.
- `DISCREPANCY` and `DISPUTED` supplier invoices cannot be paid (`422`) until `APPROVED`.
- `OVERDUE` is a derived display indicator (`status !== 'VOID' && outstanding > 0 && dueDate < NOW()`).

## 2. API Endpoints
- `GET /api/sales/invoices/:id/payments` (`Admin`, `Manager`, `Sales`)
- `POST /api/sales/invoices/:id/payments` (`Admin`, `Manager`, supports `X-Idempotency-Key`)
- `POST /api/sales/payments/:id/reverse` (`Admin`, `Manager`, supports `X-Idempotency-Key`)
- `GET /api/purchasing/invoices/:id/payments` (`Admin`, `Manager`)
- `POST /api/purchasing/invoices/:id/payments` (`Admin`, `Manager`, supports `X-Idempotency-Key`)
- `POST /api/purchasing/payments/:id/reverse` (`Admin`, `Manager`, supports `X-Idempotency-Key`)
