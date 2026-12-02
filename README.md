# Nexora ERP — Inventory, Sales & Purchasing Management MVP

**Author:** Firomsa Girma Worku  
**Nexora Applicant ID:** `NXT-2026-01156`  
**Program:** Nexora Technologies Full-Stack Internship Program  

---

## Project Idea & Overview

Small and medium-sized businesses often track products, stock counts, customer orders, and supplier purchases across disconnected spreadsheets, leading to overselling, stock discrepancies, and weak auditability.

**Nexora ERP** solves this as a centralized **Modular Monolith** web application that connects products, warehouses, stock balances, suppliers, customers, purchasing, and sales through shared relational data, atomic PostgreSQL transactions, and role-based access control (**Admin**, **Manager**, **Sales**, **Warehouse**).

### Key Capabilities
- **Authentication & RBAC:** JWT (`HS256`) authentication, `bcryptjs` password hashing, role-based route and service guards, and employee administration (`/users`).
- **Dashboard & Analytics:** Live operational KPIs (Sales Total, Pending Orders, Low-Stock Alerts, Products, Warehouses, Suppliers, Customers) and a Recharts sales revenue trend chart.
- **Catalogue & Warehouses:** Product & category administration and multi-warehouse configuration.
- **Inventory & Ledger:** Real-time `onHand`, `reserved`, and `available` stock balances, append-only `stock_movements` ledger, idempotent stock adjustments, and deadlock-safe inter-warehouse transfers.
- **Purchasing & Partial Receiving:** Supplier management, Purchase Orders (`DRAFT`, `ORDERED`, `PARTIALLY_RECEIVED`, `FULLY_RECEIVED`, `CANCELLED`), and multi-delivery goods receiving with over-receiving prevention.
- **Sales & Atomic Fulfillment:** Customer management, Sales Orders (`DRAFT`, `CONFIRMED`, `FULFILLED`, `CANCELLED`), stock reservation on confirmation, reservation release on cancellation, and atomic fulfillment with duplicate-operation prevention.
- **Audit Trail & CSV Reports:** Append-only `audit_logs` viewer (`/audit-logs`) and CSV exports (`/api/reports/sales/csv`, `/api/reports/stock/csv`).
- **Explicit Demo Mode:** Frontend preview mode (`WorkflowModeBanner`) for exploring Purchasing, Inventory, and Sales UI workflows without mutating the database.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, Vite 8, JavaScript (ES6+ Modules), Tailwind CSS 3, Radix UI (shadcn/ui), React Router 8, TanStack Query 5, Zustand 5, React Hook Form, Zod, Recharts, Axios, Lucide React |
| **Backend** | Node.js, Express 5, JavaScript (ES6+ Modules), Prisma ORM 7, Zod 4, JWT (`jsonwebtoken`), `bcryptjs`, Helmet, CORS, Express Rate Limit |
| **Database** | PostgreSQL 17 (Docker Compose) with 19 Prisma models and transactional row-level locking (`SELECT ... FOR UPDATE`) |
| **Testing & Lint** | Jest, Supertest, Node `node --test`, Oxlint |
| **API Docs** | OpenAPI 3.0.3 (`GET /api/docs.json`) |

---

## Getting Started (Quick Start)

### Prerequisites
- **Node.js** (v20+ recommended) & **npm**
- **Docker Desktop** (for PostgreSQL)

### 1. Clone & Configure Environment
```bash
git clone https://github.com/fromsagirma/nexora-erp.git
cd nexora-erp
cp .env.example .env
cp frontend/.env.example frontend/.env
```
Update `.env` with strong local passwords and a random `JWT_SECRET` (never commit `.env` or `.env.test`).

### 2. Start PostgreSQL
```bash
docker compose up -d
```

### 3. Setup & Start Backend (`http://localhost:8000`)
```bash
cd backend
npm install
npx prisma generate
npx prisma migrate deploy
npm run db:seed
npm run dev
```
*(Optional: run `npm run db:create-admin` to create an initial Admin account.)*

### 4. Setup & Start Frontend (`http://localhost:5173`)
In a new terminal from the repository root:
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.  
OpenAPI specification is available at `http://localhost:8000/api/docs.json`.

---

## Verification & Test Commands

### Backend (Jest + Supertest against `nexora_erp_test`)
```bash
cd backend
npm test
```

### Frontend (Lint, Unit Tests & Production Build)
```bash
cd frontend
npm run lint
node --test tests/*.test.mjs
npm run build
```

---

## Documentation
- [Technical Proposal](docs/proposal/technical-proposal.md)
- [Functional Requirements](docs/requirements/functional-requirements.md)
- [System Architecture](docs/architecture/system-architecture.md)
- [Database ERD](docs/database/erd.md)
- [Testing Plan](docs/testing/testing-plan.md)
