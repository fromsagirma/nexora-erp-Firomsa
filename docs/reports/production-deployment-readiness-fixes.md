# Nexora ERP — Production Deployment Readiness Fixes Report

**Target Architecture:** Vercel (React + Vite Frontend) + Render Web Service (Express + Node.js Backend) + Render PostgreSQL (`nexora_erp` / `nexora_app`)  
**Branch:** `main` (no commits, pushes, merges, or deployments executed)

---

## 1. Files Inspected
- `frontend/package.json`, `frontend/package-lock.json`, `frontend/vite.config.js`, `frontend/src/lib/api.js`, `frontend/src/app/router.jsx`, `frontend/src/store/ui.store.js`, `frontend/src/features/inventory/inventory-workflow.provider.js`, `frontend/src/features/inventory/components/WorkflowModeBanner.jsx`
- `backend/package.json`, `backend/package-lock.json`, `backend/src/app.js`, `backend/src/server.js`, `backend/src/routes/health.routes.js`, `backend/src/config/database.js`, `backend/prisma.config.js`, `backend/prisma/schema.prisma`, `backend/prisma/migrations/*`

---

## 2. Files Created & Modified (Before / After)

| File | Change | Before → After |
| :--- | :--- | :--- |
| `frontend/vercel.json` | **Created** | Added SPA rewrite `/(.*) → /index.html` with `$schema` so refreshing nested React Router routes (e.g. `/sales/invoices`, `/purchasing/invoices`) does not return 404 on Vercel. |
| `backend/src/app.js` | **Modified** | 1) Added `app.set("trust proxy", 1)` before `apiLimiter` to match Render's single edge-proxy hop and prevent spoofed `X-Forwarded-For` rate-limit bypass.<br>2) Added `resolveCorsOrigins()` which fails fast in `NODE_ENV=production` if `CORS_ORIGIN` is missing, empty, `"*"`, `localhost`/`127.0.0.1`, or an invalid URL.<br>3) Added `protectDocsInProduction` middleware to `/api/docs.json` and `/api/docs` (requires `Admin` JWT in production: `401` unauthenticated, `403` non-Admin, `200` Admin; remains open in local development). |
| `backend/src/server.js` | **Modified** | Changed `Number(process.env.PORT)` → `Number(process.env.PORT) || 8000` and `app.listen(PORT, ...)` → `app.listen(PORT, "0.0.0.0", ...)` while preserving graceful shutdown and DB pre-check. |
| `frontend/src/features/inventory/inventory-workflow.provider.js` | **Modified** | Added `resolveWorkflowMode(requestedMode, isProd)` so `ENV_WORKFLOW_MODE` is always `"real"` when `import.meta.env.PROD` is true. |
| `frontend/src/store/ui.store.js` | **Modified** | Guarded initial `workflowMode`, `setWorkflowMode`, and `onRehydrateStorage` with `resolveWorkflowMode` so production always runs in `"real"` mode and cannot restore demo mode. |
| `frontend/src/features/inventory/components/WorkflowModeBanner.jsx` | **Modified** | Returns `null` when `import.meta.env.PROD` is true; removed stale Phase 9A-Fix note in dev mode. |
| `backend/tests/deploymentReadiness.test.js` | **Created** | Verifies `resolveCorsOrigins` production fail-fast rules, `trust proxy = 1`, `X-Forwarded-For` handling, `/api/health/db`, and Swagger production RBAC (`401`/`403`/`200`). |
| `frontend/tests/deploymentReadiness.test.jsx` | **Created** | Verifies `resolveWorkflowMode` production lock and `frontend/vercel.json` SPA rewrite validity. |

---

## 3. Commands Executed & Verification Results

- `cd backend && npx prisma validate` → **Passed** (`schema.prisma is valid`).
- `cd backend && npx prisma generate` → **Passed** (Prisma Client `v7.10.1` generated).
- `cd backend && npm test` → **9 / 9 Jest suites passed, 89 / 89 tests passed** (includes `deploymentReadiness.test.js` + all existing auth, inventory, purchasing, sales, invoicing, and payment suites).
- `cd frontend && npm run lint` (`oxlint`) → **0 errors**, 2 fast-refresh helper export warnings in `SupplierInvoiceDetailDialog.jsx`.
- `cd frontend && npm test` → `node --test tests/*.test.mjs`: **22 / 22 passed**; `vitest run`: **19 / 19 passed** across 5 files.
- `cd frontend && npm run build` (`vite build`) → **Succeeded in 15.76s**.
- Bundle scan (`Select-String -Path "frontend/dist/assets/*.js" -Pattern "localhost:8000|JWT_SECRET|DATABASE_URL"`) → **0 matches**.

---

## 4. Database Role & Permission Findings (`nexora_erp` / `nexora_app`)
- **Runtime ([backend/src/config/database.js](file:///c:/Users/User/Documents/Nexora_Technologies/nexora-erp/backend/src/config/database.js)):** Connects using `DATABASE_URL_APP`.
- **Migrations ([backend/prisma.config.js](file:///c:/Users/User/Documents/Nexora_Technologies/nexora-erp/backend/prisma.config.js)):** Connects using `DATABASE_URL_MIGRATOR`.
- **Render PostgreSQL (`nexora_erp`, user `nexora_app`):**
  - Because `nexora_app` was created as the primary Render PostgreSQL user for `nexora_erp`, verify its actual PostgreSQL privileges (`\du` / `SELECT current_user, usesuper, usecreatedb ...` and schema/table ownership) in Render's `psql` shell before assuming least-privilege vs. owner status.
  - All 7 Prisma migrations are forward-only and grant `nexora_app` privileges safely via `IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nexora_app')`.
  - Required runtime permissions for `nexora_app`: `USAGE` on schema `public`; `SELECT, INSERT, UPDATE, DELETE` on all business/auth tables (and `USAGE, SELECT` on any sequences).
  - Do **not** run `prisma migrate reset` or `prisma db push` in production; use `npx prisma migrate deploy` with `DATABASE_URL_MIGRATOR`.

---

## 5. Required Environment Variable NAMES (Never Values)

### Vercel (`root: frontend`, `build: npm run build`, `output: dist`)
- `VITE_API_BASE_URL` (set to `https://<your-render-backend>.onrender.com/api`)

### Render Web Service (`root: backend`, `build: npm ci && npx prisma generate`, `start: npm start`, `health: /api/health/db`)
- `NODE_ENV` (`production`)
- `PORT` (managed by Render)
- `CORS_ORIGIN` (comma-separated HTTPS Vercel origin(s), e.g. `https://<your-app>.vercel.app`)
- `JWT_SECRET`
- `JWT_EXPIRES_IN` (optional, default `15m`)
- `JWT_REFRESH_DAYS` (optional, default `7`)
- `DATABASE_URL_APP`
- `DATABASE_URL_MIGRATOR`

---

## 6. Remaining Dashboard Steps & Unresolved Risks
1. Commit and push changes to `main` after your review.
2. In Render Shell / CI, run `npx prisma migrate deploy` against `nexora_erp` (and `npm run db:create-admin` once if no Admin user exists yet in `nexora_erp`).
3. Configure Render Web Service & Vercel env vars listed above, then verify `/api/health/db` (`200`) and end-to-end login/invoicing/payment flows in the live browser.
4. **Unresolved Risk:** Verify whether `nexora_app` on Render PostgreSQL is the table owner or a restricted role; if restricted, ensure `DATABASE_URL_MIGRATOR` uses the owner role when running `npx prisma migrate deploy`.

---

## 7. Final Deployment Readiness Assessment
**READY FOR DEPLOYMENT** once the changes on `main` are pushed and the Render/Vercel environment variables + one-time `npx prisma migrate deploy` are executed.
