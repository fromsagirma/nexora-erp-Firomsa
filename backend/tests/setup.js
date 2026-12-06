import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { setPrismaClient } from "../src/services/inventory.service.js";

// Load test environment
const __dirname = fileURLToPath(new URL(".", import.meta.url));
config({ path: resolve(__dirname, "../../.env.test") });

// Validate test database name - MUST be exactly 'nexora_erp_test'
function validateTestDatabaseUrl(url, envVarName) {
  if (!url) {
    throw new Error(`${envVarName} is not set. Tests cannot run without a test database.`);
  }

  // Parse the URL to extract database name
  try {
    const parsed = new URL(url);
    const dbName = parsed.pathname.slice(1); // Remove leading slash
    if (dbName !== "nexora_erp_test") {
      throw new Error(
        `TEST DATABASE GUARD: Database name must be 'nexora_erp_test', got '${dbName}'. ` +
        `Refusing to run tests against non-test database. ` +
        `Set ${envVarName} in .env.test to point to the test database.`
      );
    }
  } catch (e) {
    if (e.message.includes("TEST DATABASE GUARD")) throw e;
    throw new Error(`Invalid ${envVarName} format: ${e.message}`);
  }
}

validateTestDatabaseUrl(process.env.DATABASE_URL_TEST, "DATABASE_URL_TEST");
validateTestDatabaseUrl(process.env.DATABASE_URL_TEST_CLEANUP, "DATABASE_URL_TEST_CLEANUP");

// Create cleanup Prisma client FIRST - uses migrator credentials for GRANT operations
const cleanupAdapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL_TEST_CLEANUP,
});

export const cleanupPrisma = new PrismaClient({ adapter: cleanupAdapter });

// Apply grants BEFORE creating app client - grants must be visible to new connections
async function applyGrants() {
  await cleanupPrisma.$connect();

  // Grant required permissions to nexora_app for test operations
  // These are needed for the application to function correctly with raw queries
  const grants = [
    `GRANT USAGE ON SCHEMA public TO nexora_app;`,
    `GRANT UPDATE, INSERT, REFERENCES ON TABLE idempotency_keys TO nexora_app;`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE stock_balances TO nexora_app;`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE stock_movements TO nexora_app;`,
    `GRANT SELECT ON TABLE warehouses TO nexora_app;`,
    `GRANT SELECT ON TABLE products TO nexora_app;`,
    `GRANT SELECT ON TABLE categories TO nexora_app;`,
    `GRANT SELECT, REFERENCES ON TABLE roles TO nexora_app;`,
    `GRANT SELECT, REFERENCES, INSERT, UPDATE ON TABLE users TO nexora_app;`,
    `GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO nexora_app;`,
    // Phase 1B tables for purchasing, sales, reservations, and formal adjustments
    `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE stock_adjustments TO nexora_app;`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE stock_reservations TO nexora_app;`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE purchase_orders TO nexora_app;`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE purchase_order_items TO nexora_app;`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE purchase_receipts TO nexora_app;`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE purchase_receipt_items TO nexora_app;`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE sales_orders TO nexora_app;`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE sales_order_items TO nexora_app;`,
    `GRANT SELECT, INSERT, UPDATE ON TABLE suppliers TO nexora_app;`,
    `GRANT SELECT, INSERT, UPDATE ON TABLE customers TO nexora_app;`,
    `GRANT SELECT, INSERT ON TABLE audit_logs TO nexora_app;`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE document_sequences TO nexora_app;`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE sales_invoices TO nexora_app;`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE sales_invoice_items TO nexora_app;`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE supplier_invoices TO nexora_app;`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE supplier_invoice_items TO nexora_app;`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE customer_payments TO nexora_app;`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE supplier_payments TO nexora_app;`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE refresh_tokens TO nexora_app;`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE revoked_tokens TO nexora_app;`,
  ];

  for (const grant of grants) {
    try {
      await cleanupPrisma.$executeRawUnsafe(grant);
      console.log("GRANT SUCCESS:", grant);
    } catch (e) {
      // Ignore if already granted
      console.log("GRANT SKIPPED/FAILED:", grant, "Error:", e.message);
    }
  }
}

// Apply grants BEFORE creating app Prisma client
await applyGrants();

// NOW create test Prisma client - ONLY uses DATABASE_URL_TEST (app user), NO FALLBACK
const appAdapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL_TEST,
});

export const prisma = new PrismaClient({ adapter: appAdapter });

// Initialize the inventory service with the test Prisma client (app user)
setPrismaClient(prisma);

// Create required role fixtures if missing
// This is safe to run repeatedly due to upsert
const roles = [
  { name: "Admin", description: "Manages the ERP system and its users." },
  { name: "Manager", description: "Oversees business operations and reporting." },
  { name: "Sales", description: "Manages customer and sales operations." },
  { name: "Warehouse", description: "Manages warehouse and inventory operations." },
];

for (const role of roles) {
  await cleanupPrisma.role.upsert({
    where: { name: role.name },
    update: { description: role.description },
    create: role,
  });
}

// Global test setup
beforeAll(async () => {
  // Ensure clean state
  await prisma.$connect();
  await cleanupPrisma.$connect();

  // Clean up any leftover test data from previous runs
  await cleanupPrisma.idempotencyKey.deleteMany({ where: {} });
  await cleanupPrisma.stockMovement.deleteMany({ where: {} });
  await cleanupPrisma.stockAdjustment.deleteMany({ where: {} });
  await cleanupPrisma.stockReservation.deleteMany({ where: {} });
  await cleanupPrisma.purchaseReceiptItem.deleteMany({ where: {} });
  await cleanupPrisma.purchaseReceipt.deleteMany({ where: {} });
  await cleanupPrisma.supplierPayment.deleteMany({ where: {} });
  await cleanupPrisma.supplierInvoiceItem.deleteMany({ where: {} });
  await cleanupPrisma.supplierInvoice.deleteMany({ where: {} });
  await cleanupPrisma.purchaseOrderItem.deleteMany({ where: {} });
  await cleanupPrisma.purchaseOrder.deleteMany({ where: {} });
  await cleanupPrisma.customerPayment.deleteMany({ where: {} });
  await cleanupPrisma.salesInvoiceItem.deleteMany({ where: {} });
  await cleanupPrisma.salesInvoice.deleteMany({ where: {} });
  await cleanupPrisma.salesOrderItem.deleteMany({ where: {} });
  await cleanupPrisma.salesOrder.deleteMany({ where: {} });
  await cleanupPrisma.auditLog.deleteMany({ where: {} });
  await cleanupPrisma.stockBalance.deleteMany({ where: {} });
  await cleanupPrisma.supplier.deleteMany({ where: { name: { startsWith: "Test Supplier" } } });
  await cleanupPrisma.customer.deleteMany({ where: { name: { startsWith: "Test Customer" } } });
  await cleanupPrisma.warehouse.deleteMany({ where: { name: { startsWith: "Race" } } });
  await cleanupPrisma.warehouse.deleteMany({ where: { name: { startsWith: "New" } } });
  await cleanupPrisma.warehouse.deleteMany({ where: { name: { in: ["Warehouse A", "Warehouse B", "Int Warehouse A", "Int Warehouse B"] } } });
  await cleanupPrisma.product.deleteMany({ where: { sku: { in: ["TEST-SKU-001", "INT-TEST-001"] } } });
  await cleanupPrisma.category.deleteMany({ where: { name: { in: ["Test Category"] } } });
  await cleanupPrisma.user.deleteMany({ where: { email: { in: ["test@example.com", "warehouse@test.com", "sales@test.com"] } } });
});

afterAll(async () => {
  await prisma.$disconnect();
  await cleanupPrisma.$disconnect();
});

// Clean up test data between tests - ONLY on test database
// Uses cleanupPrisma (migrator user) which has DELETE permissions
afterEach(async () => {
  // Delete in reverse order of dependencies
  await cleanupPrisma.idempotencyKey.deleteMany({ where: {} });
  await cleanupPrisma.stockMovement.deleteMany({ where: {} });
  await cleanupPrisma.stockAdjustment.deleteMany({ where: {} });
  await cleanupPrisma.stockReservation.deleteMany({ where: {} });
  await cleanupPrisma.purchaseReceiptItem.deleteMany({ where: {} });
  await cleanupPrisma.purchaseReceipt.deleteMany({ where: {} });
  await cleanupPrisma.supplierPayment.deleteMany({ where: {} });
  await cleanupPrisma.supplierInvoiceItem.deleteMany({ where: {} });
  await cleanupPrisma.supplierInvoice.deleteMany({ where: {} });
  await cleanupPrisma.purchaseOrderItem.deleteMany({ where: {} });
  await cleanupPrisma.purchaseOrder.deleteMany({ where: {} });
  await cleanupPrisma.customerPayment.deleteMany({ where: {} });
  await cleanupPrisma.salesInvoiceItem.deleteMany({ where: {} });
  await cleanupPrisma.salesInvoice.deleteMany({ where: {} });
  await cleanupPrisma.salesOrderItem.deleteMany({ where: {} });
  await cleanupPrisma.salesOrder.deleteMany({ where: {} });
  await cleanupPrisma.auditLog.deleteMany({ where: {} });
  await cleanupPrisma.stockBalance.deleteMany({ where: {} });
  // Note: We don't delete products, warehouses, users as they're reference data
});