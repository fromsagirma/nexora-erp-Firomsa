
import express from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import swaggerUi from "swagger-ui-express";

import healthRoutes from "./routes/health.routes.js";
import authRoutes from "./routes/auth.routes.js";
import userRoutes from "./routes/user.routes.js";
import categoryRoutes from "./routes/category.routes.js";
import productRoutes from "./routes/product.routes.js";
import warehouseRoutes from "./routes/warehouse.routes.js";
import inventoryRoutes from "./routes/inventory.routes.js";
import supplierRoutes from "./routes/supplier.routes.js";
import customerRoutes from "./routes/customer.routes.js";
import purchasingRoutes from "./routes/purchasing.routes.js";
import supplierInvoiceRoutes from "./routes/supplierInvoice.routes.js";
import salesRoutes from "./routes/sales.routes.js";
import salesInvoiceRoutes from "./routes/salesInvoice.routes.js";
import auditRoutes from "./routes/audit.routes.js";
import reportRoutes from "./routes/report.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import { openApiSpec } from "./docs/openapi.js";
import { authenticate } from "./middleware/auth.middleware.js";
import { authorizeRoles } from "./middleware/role.middleware.js";

/**
 * Resolves and validates allowed CORS origins.
 * In production, fails fast if CORS_ORIGIN is missing, empty, wildcard, or invalid.
 */
export function resolveCorsOrigins({
  nodeEnv = process.env.NODE_ENV,
  corsOriginRaw = process.env.CORS_ORIGIN,
} = {}) {
  const isProd = nodeEnv === "production";
  const raw = String(corsOriginRaw || "").trim();

  if (!raw) {
    if (isProd) {
      throw new Error("CORS_ORIGIN must be configured in production.");
    }
    return ["http://localhost:5173"];
  }

  const origins = raw
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  if (origins.length === 0) {
    if (isProd) {
      throw new Error("CORS_ORIGIN must contain at least one valid origin in production.");
    }
    return ["http://localhost:5173"];
  }

  return origins.map((origin) => {
    if (origin === "*") {
      throw new Error("Wildcard '*' is not allowed in CORS_ORIGIN when credentials are enabled.");
    }
    let parsed;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error(`Invalid CORS_ORIGIN entry: "${origin}".`);
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error(`CORS_ORIGIN must use http or https protocol: "${origin}".`);
    }
    if (isProd && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")) {
      throw new Error(`Localhost origin "${origin}" is not allowed in production CORS_ORIGIN.`);
    }
    return parsed.origin;
  });
}

const app = express();

// Render terminates TLS at a single edge proxy hop.
app.set("trust proxy", 1);

const allowedOrigins = resolveCorsOrigins();

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      const err = new Error("Not allowed by CORS.");
      err.status = 403;
      return callback(err);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: "1mb" }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

app.use("/api", apiLimiter);

// Public health endpoints.
app.use("/api/health", healthRoutes);

// Authentication endpoints.
app.use("/api/auth", authRoutes);

// User management endpoints.

app.use("/api/users", userRoutes);

// Categories API.
app.use("/api/categories", categoryRoutes);

// Products API.
app.use("/api/products", productRoutes);

// Warehouses API.
app.use("/api/warehouses", warehouseRoutes);

// Inventory API.
app.use("/api/inventory", inventoryRoutes);

// Suppliers & Customers APIs.
app.use("/api/suppliers", supplierRoutes);
app.use("/api/customers", customerRoutes);

// Purchasing, Goods Receiving & Supplier Invoicing APIs.
app.use("/api/purchasing/invoices", supplierInvoiceRoutes);
app.use("/api/purchasing", purchasingRoutes);

// Sales Orders, Fulfillment & Customer Invoicing APIs.
app.use("/api/sales/invoices", salesInvoiceRoutes);
app.use("/api/sales", salesRoutes);

// Audit Logs, Dashboard & CSV Reports APIs.
app.use("/api/audit-logs", auditRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/dashboard", dashboardRoutes);
function protectDocsInProduction(req, res, next) {
  if (process.env.NODE_ENV !== "production") {
    return next();
  }
  return authenticate(req, res, (authErr) => {
    if (authErr) return next(authErr);
    return authorizeRoles("Admin")(req, res, next);
  });
}

app.get("/api/docs.json", protectDocsInProduction, (req, res) =>
  res.status(200).json(openApiSpec)
);
app.use(
  "/api/docs",
  protectDocsInProduction,
  swaggerUi.serve,
  swaggerUi.setup(openApiSpec, {
    customSiteTitle: "Nexora ERP API Docs",
  })
);

// Handle unknown routes.
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Central error handler.
app.use((error, req, res, next) => {
  console.error("Unhandled application error:", error);

  res.status(error.status || 500).json({
    success: false,
    message: error.status
      ? error.message
      : "Internal server error.",
  });
});

export default app;
