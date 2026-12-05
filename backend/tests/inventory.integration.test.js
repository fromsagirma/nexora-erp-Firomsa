
import {
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterAll,
} from "@jest/globals";

import request from "supertest";
import express from "express";
import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import jwt from "jsonwebtoken";

import inventoryRoutes from "../src/routes/inventory.routes.js";

import {
  authenticate,
  setTestPrismaClient,
} from "../src/middleware/auth.middleware.js";

import { setPrismaClient } from "../src/services/inventory.service.js";

import { prisma, cleanupPrisma } from "./setup.js";

// --------------------------------------------------
// Environment configuration
// --------------------------------------------------

const __dirname = fileURLToPath(new URL(".", import.meta.url));

config({
  path: resolve(__dirname, "../../.env.test"),
});

// --------------------------------------------------
// Test database safety guard
// --------------------------------------------------

function validateTestDatabaseUrl(url) {
  if (!url) {
    throw new Error(
      "DATABASE_URL_TEST is not set. Tests cannot run without a test database."
    );
  }

  try {
    const parsed = new URL(url);
    const dbName = parsed.pathname.slice(1);

    if (dbName !== "nexora_erp_test") {
      throw new Error(
        `TEST DATABASE GUARD: Database name must be 'nexora_erp_test', got '${dbName}'. ` +
          "Refusing to run tests against a non-test database."
      );
    }
  } catch (error) {
    if (error.message.includes("TEST DATABASE GUARD")) {
      throw error;
    }

    throw new Error(
      `Invalid DATABASE_URL_TEST format: ${error.message}`
    );
  }
}

validateTestDatabaseUrl(process.env.DATABASE_URL_TEST);

// --------------------------------------------------
// JWT configuration
// --------------------------------------------------

const JWT_SECRET = process.env.JWT_SECRET || "test-secret";
const JWT_ISSUER = "nexora-erp";
const JWT_AUDIENCE = "nexora-erp-api";

// --------------------------------------------------
// Test application
// --------------------------------------------------

function createTestApp() {
  const app = express();

  app.use(express.json({ limit: "1mb" }));

  app.use(
    "/api/inventory",
    authenticate,
    inventoryRoutes
  );

  return app;
}

// --------------------------------------------------
// Test fixtures
// --------------------------------------------------

let app;

let testUserId;
let testUserToken;

let testProductId;

let testWarehouseAId;
let testWarehouseBId;

// --------------------------------------------------
// Main integration test suite
// --------------------------------------------------

describe("Inventory API Integration Tests", () => {
  // ------------------------------------------------
  // Global test setup
  // ------------------------------------------------

  beforeAll(async () => {
    // IMPORTANT:
    // Both authentication and inventory services must
    // use the test database Prisma client.
    setTestPrismaClient(prisma);
    setPrismaClient(prisma);

    // Apply the minimum application-role permissions
    // using the test database cleanup/migrator client.
    const grants = [
      `GRANT USAGE ON SCHEMA public TO nexora_app;`,

      `GRANT SELECT, INSERT, UPDATE, DELETE
       ON TABLE idempotency_keys TO nexora_app;`,

      `GRANT SELECT, INSERT, UPDATE, DELETE
       ON TABLE stock_balances TO nexora_app;`,

      `GRANT SELECT, INSERT, UPDATE, DELETE
       ON TABLE stock_movements TO nexora_app;`,

      `GRANT SELECT ON TABLE warehouses TO nexora_app;`,
      `GRANT SELECT ON TABLE products TO nexora_app;`,
      `GRANT SELECT ON TABLE categories TO nexora_app;`,

      `GRANT SELECT, REFERENCES ON TABLE roles TO nexora_app;`,

      `GRANT SELECT, REFERENCES, INSERT, UPDATE
       ON TABLE users TO nexora_app;`,
    ];

    for (const grant of grants) {
      try {
        await cleanupPrisma.$executeRawUnsafe(grant);
      } catch (error) {
        throw new Error(
          `Failed to apply test database grant: ${grant}\n${error.message}`
        );
      }
    }

    // ----------------------------------------------
    // Create Manager role test user (authorized for direct adjustments & transfers)
    // ----------------------------------------------

    const managerRole = await cleanupPrisma.role.findFirst({
      where: {
        name: "Manager",
      },
    });

    if (!managerRole) {
      throw new Error(
        "Manager role does not exist in the test database."
      );
    }

    const user = await cleanupPrisma.user.upsert({
      where: {
        email: "manager@test.com",
      },
      update: {
        fullName: "Test Manager User",
        passwordHash: "hashed",
        roleId: managerRole.id,
      },
      create: {
        fullName: "Test Manager User",
        email: "manager@test.com",
        passwordHash: "hashed",
        roleId: managerRole.id,
      },
    });

    testUserId = user.id;

    // ----------------------------------------------
    // Generate test JWT
    // ----------------------------------------------

    testUserToken = jwt.sign(
      {},
      JWT_SECRET,
      {
        algorithm: "HS256",
        subject: user.id,
        expiresIn: "1h",
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      }
    );

    // ----------------------------------------------
    // Create test category
    // ----------------------------------------------

    const category = await cleanupPrisma.category.create({
      data: {
        name: "Test Category",
      },
    });

    // ----------------------------------------------
    // Create test product
    // ----------------------------------------------

    const product = await cleanupPrisma.product.create({
      data: {
        sku: "INT-TEST-001",
        name: "Integration Test Product",
        categoryId: category.id,
      },
    });

    testProductId = product.id;

    // ----------------------------------------------
    // Create test warehouses
    // ----------------------------------------------

    const warehouseA = await cleanupPrisma.warehouse.create({
      data: {
        name: "Int Warehouse A",
        location: "Loc A",
      },
    });

    testWarehouseAId = warehouseA.id;

    const warehouseB = await cleanupPrisma.warehouse.create({
      data: {
        name: "Int Warehouse B",
        location: "Loc B",
      },
    });

    testWarehouseBId = warehouseB.id;

    // ----------------------------------------------
    // Initialize source warehouse stock
    // ----------------------------------------------

    await cleanupPrisma.stockBalance.create({
      data: {
        productId: testProductId,
        warehouseId: testWarehouseAId,
        onHand: 100,
        reserved: 0,
      },
    });

    // ----------------------------------------------
    // Create test Express application
    // ----------------------------------------------

    app = createTestApp();
  });

  // ------------------------------------------------
  // Reset inventory data before every test
  // ------------------------------------------------

  beforeEach(async () => {
    await cleanupPrisma.idempotencyKey.deleteMany({
      where: {},
    });

    await cleanupPrisma.stockMovement.deleteMany({
      where: {},
    });

    await cleanupPrisma.stockBalance.deleteMany({
      where: {},
    });

    // Recreate the initial source warehouse balance.
    await cleanupPrisma.stockBalance.create({
      data: {
        productId: testProductId,
        warehouseId: testWarehouseAId,
        onHand: 100,
        reserved: 0,
      },
    });
  });

  // ------------------------------------------------
  // Disconnect test clients
  // ------------------------------------------------

  afterAll(async () => {
    await prisma.$disconnect();
    await cleanupPrisma.$disconnect();
  });

  // =================================================
  // ADJUSTMENT TESTS
  // =================================================

  describe("POST /api/inventory/adjustments", () => {
    const validAdjustment = {
      productId: null,
      warehouseId: null,
      quantity: "10.500",
      type: "ADJUSTMENT_IN",
      notes: "Integration test adjustment",
    };

    beforeEach(() => {
      validAdjustment.productId = testProductId;
      validAdjustment.warehouseId = testWarehouseAId;
    });

    it("requires idempotency key", async () => {
      const res = await request(app)
        .post("/api/inventory/adjustments")
        .set("Authorization", `Bearer ${testUserToken}`)
        .send(validAdjustment);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain("X-Idempotency-Key");
    });

    it("rejects invalid payload", async () => {
      const res = await request(app)
        .post("/api/inventory/adjustments")
        .set("Authorization", `Bearer ${testUserToken}`)
        .set("X-Idempotency-Key", "test-key-invalid")
        .send({
          ...validAdjustment,
          quantity: "-5",
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain(
        "Invalid adjustment data"
      );
    });

    it("creates adjustment successfully", async () => {
        await cleanupPrisma.stockBalance.updateMany({
        where: {
          productId: testProductId,
          warehouseId: testWarehouseAId,
        },
        data: {
          onHand: 0,
          reserved: 0,
        },
      });
      const idempotencyKey = "adj-int-1";

      const res = await request(app)
        .post("/api/inventory/adjustments")
        .set("Authorization", `Bearer ${testUserToken}`)
        .set("X-Idempotency-Key", idempotencyKey)
        .send(validAdjustment);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);

      expect(res.body.data.movement).toBeDefined();

      expect(res.body.data.movement.type).toBe(
        "ADJUSTMENT_IN"
      );

      expect(res.body.data.movement.quantity).toBe(
        "10.500"
      );

      expect(res.body.data.balance.onHand).toBe(
        "10.500"
      );

      expect(res.body.data.balance.productName).toBe(
        "Integration Test Product"
      );

      expect(res.body.data.balance.warehouseName).toBe(
        "Int Warehouse A"
      );
    });

    it("returns cached response for same key and payload", async () => {
      const idempotencyKey = "adj-int-2";

      const res1 = await request(app)
        .post("/api/inventory/adjustments")
        .set("Authorization", `Bearer ${testUserToken}`)
        .set("X-Idempotency-Key", idempotencyKey)
        .send(validAdjustment);

      expect(res1.status).toBe(201);

      const res2 = await request(app)
        .post("/api/inventory/adjustments")
        .set("Authorization", `Bearer ${testUserToken}`)
        .set("X-Idempotency-Key", idempotencyKey)
        .send(validAdjustment);

      expect(res2.status).toBe(201);
      expect(res2.body.success).toBe(true);

      expect(res2.body.message).toContain("cache");

      expect(res2.body.data.movement.id).toBe(
        res1.body.data.movement.id
      );

      expect(res2.body.data.balance.id).toBe(
        res1.body.data.balance.id
      );
    });

    it("returns 409 for same key with different payload", async () => {
      const idempotencyKey = "adj-int-3";

      await request(app)
        .post("/api/inventory/adjustments")
        .set("Authorization", `Bearer ${testUserToken}`)
        .set("X-Idempotency-Key", idempotencyKey)
        .send(validAdjustment);

      const res = await request(app)
        .post("/api/inventory/adjustments")
        .set("Authorization", `Bearer ${testUserToken}`)
        .set("X-Idempotency-Key", idempotencyKey)
        .send({
          ...validAdjustment,
          quantity: "20.000",
        });

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);

      expect(res.body.code).toBe(
        "IDEMPOTENCY_PAYLOAD_MISMATCH"
      );
    });

    it("rejects ADJUSTMENT_OUT with insufficient stock", async () => {
      await prisma.stockBalance.update({
        where: {
          productId_warehouseId: {
            productId: testProductId,
            warehouseId: testWarehouseAId,
          },
        },
        data: {
          onHand: 5,
        },
      });

      const res = await request(app)
        .post("/api/inventory/adjustments")
        .set("Authorization", `Bearer ${testUserToken}`)
        .set("X-Idempotency-Key", "adj-int-4")
        .send({
          ...validAdjustment,
          type: "ADJUSTMENT_OUT",
          quantity: "10.000",
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);

      expect(res.body.message).toContain(
        "Insufficient available stock"
      );
    });

    it("does not consume key on validation error", async () => {
      const idempotencyKey = "adj-int-5";

      await request(app)
        .post("/api/inventory/adjustments")
        .set("Authorization", `Bearer ${testUserToken}`)
        .set("X-Idempotency-Key", idempotencyKey)
        .send({
          ...validAdjustment,
          quantity: "invalid",
        });

      const res = await request(app)
        .post("/api/inventory/adjustments")
        .set("Authorization", `Bearer ${testUserToken}`)
        .set("X-Idempotency-Key", idempotencyKey)
        .send(validAdjustment);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
    });
  });

  // =================================================
  // TRANSFER TESTS
  // =================================================

  describe("POST /api/inventory/transfers", () => {
    const validTransfer = {
      productId: null,
      fromWarehouseId: null,
      toWarehouseId: null,
      quantity: "10.000",
      notes: "Integration test transfer",
    };

    beforeEach(() => {
      validTransfer.productId = testProductId;
      validTransfer.fromWarehouseId = testWarehouseAId;
      validTransfer.toWarehouseId = testWarehouseBId;
    });

    it("requires idempotency key", async () => {
      const res = await request(app)
        .post("/api/inventory/transfers")
        .set("Authorization", `Bearer ${testUserToken}`)
        .send(validTransfer);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);

      expect(res.body.message).toContain(
        "X-Idempotency-Key"
      );
    });

    it("rejects invalid payload", async () => {
      const res = await request(app)
        .post("/api/inventory/transfers")
        .set("Authorization", `Bearer ${testUserToken}`)
        .set("X-Idempotency-Key", "trans-int-invalid")
        .send({
          ...validTransfer,
          quantity: "-5",
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it("rejects same warehouse transfer", async () => {
      const res = await request(app)
        .post("/api/inventory/transfers")
        .set("Authorization", `Bearer ${testUserToken}`)
        .set("X-Idempotency-Key", "trans-int-same")
        .send({
          ...validTransfer,
          toWarehouseId: testWarehouseAId,
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);

      expect(res.body.message).toContain("different");
    });

    it("creates transfer successfully", async () => {
      const idempotencyKey = "trans-int-1";

      const res = await request(app)
        .post("/api/inventory/transfers")
        .set("Authorization", `Bearer ${testUserToken}`)
        .set("X-Idempotency-Key", idempotencyKey)
        .send(validTransfer);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);

      expect(res.body.data.transferOut).toBeDefined();

      expect(res.body.data.transferOut.type).toBe(
        "TRANSFER_OUT"
      );

      expect(res.body.data.transferIn).toBeDefined();

      expect(res.body.data.transferIn.type).toBe(
        "TRANSFER_IN"
      );

      expect(res.body.data.fromBalance.onHand).toBe(
        "90.000"
      );

      expect(res.body.data.toBalance.onHand).toBe(
        "10.000"
      );

      expect(res.body.data.fromBalance.warehouseName).toBe(
        "Int Warehouse A"
      );

      expect(res.body.data.toBalance.warehouseName).toBe(
        "Int Warehouse B"
      );

      expect(res.body.data.transferOut.productName).toBe(
        "Integration Test Product"
      );

      expect(res.body.data.transferIn.productName).toBe(
        "Integration Test Product"
      );
    });

    it("returns cached response for same key and payload", async () => {
      const idempotencyKey = "trans-int-2";

      const res1 = await request(app)
        .post("/api/inventory/transfers")
        .set("Authorization", `Bearer ${testUserToken}`)
        .set("X-Idempotency-Key", idempotencyKey)
        .send(validTransfer);

      expect(res1.status).toBe(201);

      const res2 = await request(app)
        .post("/api/inventory/transfers")
        .set("Authorization", `Bearer ${testUserToken}`)
        .set("X-Idempotency-Key", idempotencyKey)
        .send(validTransfer);

      expect(res2.status).toBe(201);
      expect(res2.body.message).toContain("cache");

      expect(res2.body.data.transferOut.id).toBe(
        res1.body.data.transferOut.id
      );

      expect(res2.body.data.transferIn.id).toBe(
        res1.body.data.transferIn.id
      );

      expect(res2.body.data.fromBalance.id).toBe(
        res1.body.data.fromBalance.id
      );

      expect(res2.body.data.toBalance.id).toBe(
        res1.body.data.toBalance.id
      );
    });

    it("returns 409 for same key with different payload", async () => {
      const idempotencyKey = "trans-int-3";

      await request(app)
        .post("/api/inventory/transfers")
        .set("Authorization", `Bearer ${testUserToken}`)
        .set("X-Idempotency-Key", idempotencyKey)
        .send(validTransfer);

      const res = await request(app)
        .post("/api/inventory/transfers")
        .set("Authorization", `Bearer ${testUserToken}`)
        .set("X-Idempotency-Key", idempotencyKey)
        .send({
          ...validTransfer,
          quantity: "20.000",
        });

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);

      expect(res.body.code).toBe(
        "IDEMPOTENCY_PAYLOAD_MISMATCH"
      );
    });

    it("rejects transfer with insufficient source stock", async () => {
      await prisma.stockBalance.update({
        where: {
          productId_warehouseId: {
            productId: testProductId,
            warehouseId: testWarehouseAId,
          },
        },
        data: {
          onHand: 5,
        },
      });

      const res = await request(app)
        .post("/api/inventory/transfers")
        .set("Authorization", `Bearer ${testUserToken}`)
        .set("X-Idempotency-Key", "trans-int-4")
        .send({
          ...validTransfer,
          quantity: "10.000",
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);

      expect(res.body.message).toContain(
        "Insufficient available stock"
      );
    });

    it("does not consume key on validation error", async () => {
      const idempotencyKey = "trans-int-5";

      await request(app)
        .post("/api/inventory/transfers")
        .set("Authorization", `Bearer ${testUserToken}`)
        .set("X-Idempotency-Key", idempotencyKey)
        .send({
          ...validTransfer,
          quantity: "invalid",
        });

      const res = await request(app)
        .post("/api/inventory/transfers")
        .set("Authorization", `Bearer ${testUserToken}`)
        .set("X-Idempotency-Key", idempotencyKey)
        .send(validTransfer);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
    });
  });

  // =================================================
  // AUTHENTICATION AND AUTHORIZATION TESTS
  // =================================================

  describe("Authentication and Authorization", () => {
    it("requires authentication", async () => {
      const res = await request(app)
        .post("/api/inventory/adjustments")
        .set("X-Idempotency-Key", "test-key")
        .send({
          productId: testProductId,
          warehouseId: testWarehouseAId,
          quantity: "10",
          type: "ADJUSTMENT_IN",
        });

      expect(res.status).toBe(401);
    });

    it("rejects unauthorized role", async () => {
      const salesRole = await cleanupPrisma.role.findFirst({
        where: {
          name: "Sales",
        },
      });

      if (!salesRole) {
        throw new Error(
          "Sales role does not exist in the test database."
        );
      }

      const salesUser = await cleanupPrisma.user.upsert({
        where: {
          email: "sales@test.com",
        },
        update: {
          fullName: "Sales User",
          passwordHash: "hashed",
          roleId: salesRole.id,
        },
        create: {
          fullName: "Sales User",
          email: "sales@test.com",
          passwordHash: "hashed",
          roleId: salesRole.id,
        },
      });

      const salesToken = jwt.sign(
        {},
        JWT_SECRET,
        {
          algorithm: "HS256",
          subject: salesUser.id,
          expiresIn: "1h",
          issuer: JWT_ISSUER,
          audience: JWT_AUDIENCE,
        }
      );

      const res = await request(app)
        .post("/api/inventory/adjustments")
        .set("Authorization", `Bearer ${salesToken}`)
        .set("X-Idempotency-Key", "test-key")
        .send({
          productId: testProductId,
          warehouseId: testWarehouseAId,
          quantity: "10",
          type: "ADJUSTMENT_IN",
        });

      expect(res.status).toBe(403);
    });
  });

  // =================================================
  // INVENTORY BALANCE TESTS
  // =================================================

  describe("GET /api/inventory/balances", () => {
    it("returns paginated balances", async () => {
      await prisma.stockBalance.create({
        data: {
          productId: testProductId,
          warehouseId: testWarehouseBId,
          onHand: 50,
          reserved: 0,
        },
      });

      const res = await request(app)
        .get("/api/inventory/balances")
        .set("Authorization", `Bearer ${testUserToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      expect(res.body.data.items).toHaveLength(2);
      expect(res.body.data.total).toBe(2);
    });
  });

  // =================================================
  // INVENTORY MOVEMENT TESTS
  // =================================================

  describe("GET /api/inventory/movements", () => {
    it("returns movements after adjustments", async () => {
      const idempotencyKey = "mov-test-1";

      await request(app)
        .post("/api/inventory/adjustments")
        .set("Authorization", `Bearer ${testUserToken}`)
        .set("X-Idempotency-Key", idempotencyKey)
        .send({
          productId: testProductId,
          warehouseId: testWarehouseAId,
          quantity: "10",
          type: "ADJUSTMENT_IN",
        });

      const res = await request(app)
        .get("/api/inventory/movements")
        .set("Authorization", `Bearer ${testUserToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      expect(res.body.data.items.length).toBeGreaterThanOrEqual(1);

      expect(res.body.data.items[0].type).toBe(
        "ADJUSTMENT_IN"
      );
    });
  });

  // =================================================
  // TEST DATABASE SAFETY GUARD TESTS
  // =================================================

  describe("Test Database Safety Guard", () => {
    it("verifies test database name is nexora_erp_test", async () => {
      const dbUrl = process.env.DATABASE_URL_TEST;

      expect(dbUrl).toBeDefined();
      expect(dbUrl).toContain("nexora_erp_test");
      expect(dbUrl).not.toContain("nexora_erp?");
    });

    it("verifies cleanup operations only target test database", async () => {
      await cleanupPrisma.idempotencyKey.create({
        data: {
          key: "cleanup-test-key",
          actorId: testUserId,
          operation: "STOCK_ADJUSTMENT",
          requestHash: "test-hash",
          status: "PROCESSING",
        },
      });

      const before = await cleanupPrisma.idempotencyKey.count({
        where: {
          key: "cleanup-test-key",
        },
      });

      expect(before).toBe(1);

      await cleanupPrisma.idempotencyKey.deleteMany({
        where: {
          key: "cleanup-test-key",
        },
      });

      const after = await cleanupPrisma.idempotencyKey.count({
        where: {
          key: "cleanup-test-key",
        },
      });

      expect(after).toBe(0);
    });
  });

  // =================================================
  // TRANSACTION RETRY TESTS
  // =================================================

  describe("P2034 Transaction Retry", () => {
    it("handles concurrent opposite-direction transfers with retry", async () => {
      // Ensure both warehouses have stock.
      await prisma.stockBalance.create({
        data: {
          productId: testProductId,
          warehouseId: testWarehouseBId,
          onHand: 100,
          reserved: 0,
        },
      });

      const payloadAB = {
        productId: testProductId,
        fromWarehouseId: testWarehouseAId,
        toWarehouseId: testWarehouseBId,
        quantity: "10.000",
        notes: "A to B",
      };

      const payloadBA = {
        productId: testProductId,
        fromWarehouseId: testWarehouseBId,
        toWarehouseId: testWarehouseAId,
        quantity: "5.000",
        notes: "B to A",
      };

      // Launch concurrent opposite-direction transfers.
      const promises = [
        request(app)
          .post("/api/inventory/transfers")
          .set("Authorization", `Bearer ${testUserToken}`)
          .set("X-Idempotency-Key", "retry-trans-ab")
          .send(payloadAB),

        request(app)
          .post("/api/inventory/transfers")
          .set("Authorization", `Bearer ${testUserToken}`)
          .set("X-Idempotency-Key", "retry-trans-ba")
          .send(payloadBA),
      ];

      const results = await Promise.all(promises);

      // Both requests should succeed or return a handled conflict.
      results.forEach((res) => {
        expect([201, 409]).toContain(res.status);
      });
    });
  });
});
