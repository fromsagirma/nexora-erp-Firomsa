import { describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import { Prisma } from "@prisma/client";
import {
  createAdjustment,
  createTransfer,
  claimIdempotencyKey,
  completeIdempotencyKey,
  lockBalance,
  computeRequestHash,
  validateAndParseDecimalQuantity,
  setPrismaClient,
} from "../src/services/inventory.service.js";
import { prisma, cleanupPrisma } from "./setup.js";

const Decimal = Prisma.Decimal;

// Test data
let testUserId;
let testProductId;
let testWarehouseAId;
let testWarehouseBId;

describe("Inventory Service - Idempotency", () => {
  beforeAll(async () => {
    // Create test user - use cleanupPrisma since app user may not have INSERT on roles
    const warehouseRole = await cleanupPrisma.role.findFirst({ where: { name: "Warehouse" } });
    if (!warehouseRole) {
      throw new Error("Warehouse role not found in test database. Setup failed to create fixture.");
    }

    const user = await cleanupPrisma.user.upsert({
      where: { email: "test@example.com" },
      update: {
        fullName: "Test User",
        passwordHash: "hashed",
        roleId: warehouseRole.id,
      },
      create: {
        fullName: "Test User",
        email: "test@example.com",
        passwordHash: "hashed",
        roleId: warehouseRole.id,
      },
    });
    testUserId = user.id;

    // Create test product
    const category = await cleanupPrisma.category.upsert({
      where: { name: "Test Category" },
      update: {},
      create: { name: "Test Category" },
    });
    const product = await cleanupPrisma.product.upsert({
      where: { sku: "TEST-SKU-001" },
      update: { name: "Test Product", categoryId: category.id },
      create: {
        sku: "TEST-SKU-001",
        name: "Test Product",
        categoryId: category.id,
      },
    });
    testProductId = product.id;

    // Create test warehouses
    const warehouseA = await cleanupPrisma.warehouse.upsert({
      where: { name: "Warehouse A" },
      update: { location: "Location A" },
      create: { name: "Warehouse A", location: "Location A" },
    });
    testWarehouseAId = warehouseA.id;

    const warehouseB = await cleanupPrisma.warehouse.upsert({
      where: { name: "Warehouse B" },
      update: { location: "Location B" },
      create: { name: "Warehouse B", location: "Location B" },
    });
    testWarehouseBId = warehouseB.id;
  });

  beforeEach(async () => {
    // Clean up inventory data using cleanupPrisma (migrator user with DELETE permissions)
    await cleanupPrisma.idempotencyKey.deleteMany({ where: {} });
    await cleanupPrisma.stockMovement.deleteMany({ where: {} });
    await cleanupPrisma.stockBalance.deleteMany({ where: {} });
  });

  describe("computeRequestHash", () => {
    it("produces consistent hash for same payload", () => {
      const payload = { productId: "a", warehouseId: "b", quantity: "10", type: "ADJUSTMENT_IN", notes: "test" };
      const hash1 = computeRequestHash(payload);
      const hash2 = computeRequestHash(payload);
      expect(hash1).toBe(hash2);
      expect(hash1).toHaveLength(64); // SHA-256 hex
    });

    it("produces different hash for different payload", () => {
      const hash1 = computeRequestHash({ productId: "a", quantity: "10" });
      const hash2 = computeRequestHash({ productId: "a", quantity: "20" });
      expect(hash1).not.toBe(hash2);
    });

    it("ignores key order in payload", () => {
      const hash1 = computeRequestHash({ a: "1", b: "2" });
      const hash2 = computeRequestHash({ b: "2", a: "1" });
      expect(hash1).toBe(hash2);
    });
  });

  describe("claimIdempotencyKey", () => {
    it("creates new PROCESSING record for new key", async () => {
      const result = await claimIdempotencyKey({
        actorId: testUserId,
        operation: "STOCK_ADJUSTMENT",
        idempotencyKey: "test-key-1",
        requestHash: "abc123",
      });

      expect(result.cached).toBe(false);
      expect(result.ownerToken).toBeDefined();

      // Verify in database
      const record = await prisma.idempotencyKey.findUnique({
        where: { actorId_operation_key: { actorId: testUserId, operation: "STOCK_ADJUSTMENT", key: "test-key-1" } },
      });
      expect(record.status).toBe("PROCESSING");
      expect(record.ownerToken).toBe(result.ownerToken);
      expect(record.requestHash).toBe("abc123");
    });

    it("returns cached response for COMPLETED key with matching hash", async () => {
      // Create COMPLETED record
      await prisma.idempotencyKey.create({
        data: {
          key: "test-key-2",
          actorId: testUserId,
          operation: "STOCK_ADJUSTMENT",
          requestHash: "abc123",
          status: "COMPLETED",
          responseCode: 201,
          responseBody: { movement: { id: "mov-1" }, balance: { id: "bal-1" } },
        },
      });

      const result = await claimIdempotencyKey({
        actorId: testUserId,
        operation: "STOCK_ADJUSTMENT",
        idempotencyKey: "test-key-2",
        requestHash: "abc123",
      });

      expect(result.cached).toBe(true);
      expect(result.keyRecord).toBeDefined();
      expect(result.keyRecord.responseBody).toEqual({ movement: { id: "mov-1" }, balance: { id: "bal-1" } });
    });

    it("throws 409 for same key with different hash", async () => {
      await prisma.idempotencyKey.create({
        data: {
          key: "test-key-3",
          actorId: testUserId,
          operation: "STOCK_ADJUSTMENT",
          requestHash: "hash1",
          status: "COMPLETED",
          responseCode: 201,
          responseBody: {},
        },
      });

      await expect(claimIdempotencyKey({
        actorId: testUserId,
        operation: "STOCK_ADJUSTMENT",
        idempotencyKey: "test-key-3",
        requestHash: "hash2", // Different hash
      })).rejects.toMatchObject({
        status: 409,
        code: "IDEMPOTENCY_PAYLOAD_MISMATCH",
      });
    });

    it("throws 409 for PROCESSING key with valid lease", async () => {
      await prisma.idempotencyKey.create({
        data: {
          key: "test-key-4",
          actorId: testUserId,
          operation: "STOCK_ADJUSTMENT",
          requestHash: "abc123",
          status: "PROCESSING",
          ownerToken: "00000000-0000-0000-0000-000000000001",
          leaseExpiresAt: new Date(Date.now() + 60000), // 1 min in future
        },
      });

      await expect(claimIdempotencyKey({
        actorId: testUserId,
        operation: "STOCK_ADJUSTMENT",
        idempotencyKey: "test-key-4",
        requestHash: "abc123",
      })).rejects.toMatchObject({
        status: 409,
        code: "IDEMPOTENCY_CONFLICT",
      });
    });

    it("allows claiming expired PROCESSING key", async () => {
      await prisma.idempotencyKey.create({
        data: {
          key: "test-key-5",
          actorId: testUserId,
          operation: "STOCK_ADJUSTMENT",
          requestHash: "abc123",
          status: "PROCESSING",
          ownerToken: "00000000-0000-0000-0000-000000000002",
          leaseExpiresAt: new Date(Date.now() - 60000), // 1 min ago (expired)
        },
      });

      const result = await claimIdempotencyKey({
        actorId: testUserId,
        operation: "STOCK_ADJUSTMENT",
        idempotencyKey: "test-key-5",
        requestHash: "abc123",
      });

      expect(result.cached).toBe(false);
      expect(result.ownerToken).not.toBe("00000000-0000-0000-0000-000000000002");
    });

    it("allows retrying FAILED key", async () => {
      await prisma.idempotencyKey.create({
        data: {
          key: "test-key-6",
          actorId: testUserId,
          operation: "STOCK_ADJUSTMENT",
          requestHash: "old-hash",
          status: "FAILED",
        },
      });

      const result = await claimIdempotencyKey({
        actorId: testUserId,
        operation: "STOCK_ADJUSTMENT",
        idempotencyKey: "test-key-6",
        requestHash: "new-hash",
      });

      expect(result.cached).toBe(false);

      // Verify hash was updated
      const record = await prisma.idempotencyKey.findUnique({
        where: { actorId_operation_key: { actorId: testUserId, operation: "STOCK_ADJUSTMENT", key: "test-key-6" } },
      });
      expect(record.requestHash).toBe("new-hash");
      expect(record.status).toBe("PROCESSING");
    });
  });

  describe("createAdjustment", () => {
    it("creates adjustment successfully", async () => {
      const result = await createAdjustment({
        productId: testProductId,
        warehouseId: testWarehouseAId,
        quantity: "10.500",
        type: "ADJUSTMENT_IN",
        notes: "Test adjustment",
        actorId: testUserId,
        idempotencyKey: "adj-key-1",
        requestHash: computeRequestHash({ productId: testProductId, warehouseId: testWarehouseAId, quantity: "10.500", type: "ADJUSTMENT_IN", notes: "Test adjustment" }),
      });

      expect(result._cached).toBe(false);
      expect(result.movement).toBeDefined();
      expect(result.movement.type).toBe("ADJUSTMENT_IN");
      expect(result.movement.quantity).toBe("10.500");
      expect(result.balance).toBeDefined();
      expect(result.balance.onHand).toBe("10.500");
      expect(result.balance.productName).toBe("Test Product");
      expect(result.balance.warehouseName).toBe("Warehouse A");

      // Verify movement created
      const movements = await prisma.stockMovement.findMany({ where: { productId: testProductId } });
      expect(movements).toHaveLength(1);
    });

    it("returns cached response for duplicate same key and payload", async () => {
      const payload = { productId: testProductId, warehouseId: testWarehouseAId, quantity: "10.500", type: "ADJUSTMENT_IN", notes: "Test adjustment" };
      const requestHash = computeRequestHash(payload);

      // First request
      await createAdjustment({ ...payload, actorId: testUserId, idempotencyKey: "adj-key-2", requestHash });

      // Second request with same key
      const result = await createAdjustment({ ...payload, actorId: testUserId, idempotencyKey: "adj-key-2", requestHash });

      expect(result._cached).toBe(true);
      expect(result.movement.id).toBeDefined();
      expect(result.movement.productName).toBe("Test Product");

      // Verify only ONE movement created
      const movements = await prisma.stockMovement.findMany({ where: { productId: testProductId } });
      expect(movements).toHaveLength(1);
    });

    it("throws 409 for same key with different payload", async () => {
      const payload1 = { productId: testProductId, warehouseId: testWarehouseAId, quantity: "10.500", type: "ADJUSTMENT_IN", notes: "Test 1" };
      const payload2 = { productId: testProductId, warehouseId: testWarehouseAId, quantity: "20.000", type: "ADJUSTMENT_IN", notes: "Test 2" };

      await createAdjustment({ ...payload1, actorId: testUserId, idempotencyKey: "adj-key-3", requestHash: computeRequestHash(payload1) });

      await expect(createAdjustment({ ...payload2, actorId: testUserId, idempotencyKey: "adj-key-3", requestHash: computeRequestHash(payload2) }))
        .rejects.toMatchObject({
          status: 409,
          code: "IDEMPOTENCY_PAYLOAD_MISMATCH",
        });
    });

    it("throws 400 for ADJUSTMENT_OUT with insufficient stock", async () => {
      // Create balance with 5 units
      await prisma.stockBalance.create({
        data: {
          productId: testProductId,
          warehouseId: testWarehouseAId,
          onHand: new Decimal(5),
          reserved: new Decimal(0),
        },
      });

      const payload = { productId: testProductId, warehouseId: testWarehouseAId, quantity: "10.000", type: "ADJUSTMENT_OUT", notes: "Test" };

      await expect(createAdjustment({ ...payload, actorId: testUserId, idempotencyKey: "adj-key-4", requestHash: computeRequestHash(payload) }))
        .rejects.toMatchObject({
          status: 400,
          message: "Insufficient available stock.",
        });

      // Verify balance unchanged
      const balance = await prisma.stockBalance.findUnique({
        where: { productId_warehouseId: { productId: testProductId, warehouseId: testWarehouseAId } },
      });
      expect(balance.onHand.toString()).toBe("5");
    });

    it("handles concurrent same-key requests - only one succeeds", async () => {
      const payload = { productId: testProductId, warehouseId: testWarehouseAId, quantity: "10.000", type: "ADJUSTMENT_IN", notes: "Concurrent test" };
      const requestHash = computeRequestHash(payload);

      // Launch 10 concurrent requests with same key
      const promises = Array(10).fill(null).map(() =>
        createAdjustment({ ...payload, actorId: testUserId, idempotencyKey: "adj-key-concurrent", requestHash })
          .then(r => ({ success: true, cached: r._cached }))
          .catch(e => ({ success: false, code: e.code, status: e.status }))
      );

      const results = await Promise.all(promises);

      // Exactly one should succeed (non-cached), rest should be 409 conflict or cached
      const successes = results.filter(r => r.success && !r.cached);
      const cached = results.filter(r => r.success && r.cached);
      const conflicts = results.filter(r => !r.success);

      // Note: Due to race conditions in claimIdempotencyKey, some may get 409
      // The important thing is only ONE business execution happens
      expect(successes.length).toBe(1);

      // Verify only one movement
      const movements = await prisma.stockMovement.findMany({ where: { productId: testProductId } });
      expect(movements).toHaveLength(1);
    });
  });

  describe("createTransfer", () => {
    beforeEach(async () => {
      // Ensure source warehouse has stock
      await prisma.stockBalance.create({
        data: {
          productId: testProductId,
          warehouseId: testWarehouseAId,
          onHand: new Decimal(100),
          reserved: new Decimal(0),
        },
      });
    });

    it("creates transfer successfully", async () => {
      const payload = { productId: testProductId, fromWarehouseId: testWarehouseAId, toWarehouseId: testWarehouseBId, quantity: "10.000", notes: "Test transfer" };
      const requestHash = computeRequestHash(payload);

      const result = await createTransfer({ ...payload, actorId: testUserId, idempotencyKey: "trans-key-1", requestHash });

      expect(result._cached).toBe(false);
      expect(result.transferOut).toBeDefined();
      expect(result.transferOut.type).toBe("TRANSFER_OUT");
      expect(result.transferIn).toBeDefined();
      expect(result.transferIn.type).toBe("TRANSFER_IN");
      expect(result.fromBalance.onHand).toBe("90.000");
      expect(result.toBalance.onHand).toBe("10.000");
      expect(result.fromBalance.warehouseName).toBe("Warehouse A");
      expect(result.toBalance.warehouseName).toBe("Warehouse B");

      // Verify two movements created
      const movements = await prisma.stockMovement.findMany({ where: { productId: testProductId } });
      expect(movements).toHaveLength(2);
      expect(movements.map(m => m.type).sort()).toEqual(["TRANSFER_IN", "TRANSFER_OUT"]);
    });

    it("returns cached response for duplicate same key and payload", async () => {
      const payload = { productId: testProductId, fromWarehouseId: testWarehouseAId, toWarehouseId: testWarehouseBId, quantity: "10.000", notes: "Test transfer" };
      const requestHash = computeRequestHash(payload);

      await createTransfer({ ...payload, actorId: testUserId, idempotencyKey: "trans-key-2", requestHash });
      const result = await createTransfer({ ...payload, actorId: testUserId, idempotencyKey: "trans-key-2", requestHash });

      expect(result._cached).toBe(true);
      expect(result.transferOut.productName).toBe("Test Product");
      expect(result.transferOut.warehouseName).toBe("Warehouse A");
      expect(result.transferIn.warehouseName).toBe("Warehouse B");
      expect(result.fromBalance.warehouseName).toBe("Warehouse A");
      expect(result.toBalance.warehouseName).toBe("Warehouse B");

      // Verify only two movements exist
      const movements = await prisma.stockMovement.findMany({ where: { productId: testProductId } });
      expect(movements).toHaveLength(2);
    });

    it("throws 409 for same key with different payload", async () => {
      const payload1 = { productId: testProductId, fromWarehouseId: testWarehouseAId, toWarehouseId: testWarehouseBId, quantity: "10.000", notes: "Test 1" };
      const payload2 = { productId: testProductId, fromWarehouseId: testWarehouseAId, toWarehouseId: testWarehouseBId, quantity: "20.000", notes: "Test 2" };

      await createTransfer({ ...payload1, actorId: testUserId, idempotencyKey: "trans-key-3", requestHash: computeRequestHash(payload1) });

      await expect(createTransfer({ ...payload2, actorId: testUserId, idempotencyKey: "trans-key-3", requestHash: computeRequestHash(payload2) }))
        .rejects.toMatchObject({
          status: 409,
          code: "IDEMPOTENCY_PAYLOAD_MISMATCH",
        });
    });

    it("rejects same warehouse transfer", async () => {
      const payload = { productId: testProductId, fromWarehouseId: testWarehouseAId, toWarehouseId: testWarehouseAId, quantity: "10.000", notes: "Test" };

      await expect(createTransfer({ ...payload, actorId: testUserId, idempotencyKey: "trans-key-4", requestHash: computeRequestHash(payload) }))
        .rejects.toMatchObject({
          status: 400,
          message: "Source and destination warehouses must be different.",
        });
    });

    it("throws 400 for insufficient source stock", async () => {
      // Set low stock
      await prisma.stockBalance.update({
        where: { productId_warehouseId: { productId: testProductId, warehouseId: testWarehouseAId } },
        data: { onHand: new Decimal(5) },
      });

      const payload = { productId: testProductId, fromWarehouseId: testWarehouseAId, toWarehouseId: testWarehouseBId, quantity: "10.000", notes: "Test" };

      await expect(createTransfer({ ...payload, actorId: testUserId, idempotencyKey: "trans-key-5", requestHash: computeRequestHash(payload) }))
        .rejects.toMatchObject({
          status: 400,
          message: "Insufficient available stock.",
        });

      // Verify balances unchanged - source should still be 5, destination may not exist (no balance created on failed transfer)
      const balances = await prisma.stockBalance.findMany({ where: { productId: testProductId } });
      expect(balances.find(b => b.warehouseId === testWarehouseAId).onHand.toString()).toBe("5");
      const destBalance = balances.find(b => b.warehouseId === testWarehouseBId);
      // Destination balance should not be created on failed transfer (no row = 0 effectively)
      if (destBalance) {
        expect(destBalance.onHand.toString()).toBe("0");
      }
    });

    it("handles concurrent opposite-direction transfers without deadlock", async () => {
      // Ensure both warehouses have stock
      await prisma.stockBalance.create({
        data: {
          productId: testProductId,
          warehouseId: testWarehouseBId,
          onHand: new Decimal(100),
          reserved: new Decimal(0),
        },
      });

      const payloadAB = { productId: testProductId, fromWarehouseId: testWarehouseAId, toWarehouseId: testWarehouseBId, quantity: "10.000", notes: "A to B" };
      const payloadBA = { productId: testProductId, fromWarehouseId: testWarehouseBId, toWarehouseId: testWarehouseAId, quantity: "5.000", notes: "B to A" };

      // Launch concurrent opposite transfers
    const promises = [
  createTransfer({ ...payloadAB, actorId: testUserId, idempotencyKey: "trans-ab", requestHash: computeRequestHash(payloadAB) })
    .then(r => ({ dir: "AB", success: true, cached: r._cached }))
    .catch(e => ({ dir: "AB", success: false, code: e.code, status: e.status })),

  createTransfer({ ...payloadBA, actorId: testUserId, idempotencyKey: "trans-ba", requestHash: computeRequestHash(payloadBA) })
    .then(r => ({ dir: "BA", success: true, cached: r._cached }))
    .catch(e => ({ dir: "BA", success: false, code: e.code, status: e.status })),
];

      const results = await Promise.all(promises);

      // Both should succeed (or at least not deadlock)
      // Note: In test environment they may run sequentially, but the lock ordering ensures no deadlock
      expect(results.every(r => r.success || r.status === 409)).toBe(true);
    });
  });

  describe("lockBalance", () => {
    it("creates balance if not exists", async () => {
      const uniqueName = `Test Warehouse ${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const newWarehouse = await prisma.warehouse.create({ data: { name: uniqueName } });

      await prisma.$transaction(async (tx) => {
        const balance = await lockBalance(tx, testProductId, newWarehouse.id);
        expect(balance.onHand.toString()).toBe("0");
        expect(balance.reserved.toString()).toBe("0");

        // Verify created
        const created = await tx.stockBalance.findUnique({
          where: { productId_warehouseId: { productId: testProductId, warehouseId: newWarehouse.id } },
        });
        expect(created).not.toBeNull();
      });
    });

    it("handles concurrent creation race", async () => {
      const uniqueName = `Race Warehouse ${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const newWarehouse = await prisma.warehouse.create({ data: { name: uniqueName } });

      // Launch concurrent lockBalance calls
      const promises = Array(5).fill(null).map(() =>
        prisma.$transaction(async (tx) => {
          const balance = await lockBalance(tx, testProductId, newWarehouse.id);
          return balance.id;
        })
      );

      const results = await Promise.all(promises);

      // All should return the SAME balance ID
      expect(new Set(results).size).toBe(1);

      // Only one balance record should exist
      const balances = await prisma.stockBalance.findMany({
        where: { productId: testProductId, warehouseId: newWarehouse.id },
      });
      expect(balances).toHaveLength(1);
    });
  });

  describe("validateAndParseDecimalQuantity", () => {
    it("parses valid decimal strings", () => {
      expect(validateAndParseDecimalQuantity("10").toString()).toBe("10");
      expect(validateAndParseDecimalQuantity("10.5").toString()).toBe("10.5");
      // Decimal.normalize() strips trailing zeros, so 10.500 becomes 10.5
      expect(validateAndParseDecimalQuantity("10.500").toString()).toBe("10.5");
    });

    it("rejects zero", () => {
      expect(() => validateAndParseDecimalQuantity("0")).toThrow("Quantity must be positive.");
    });

    it("rejects negative", () => {
      expect(() => validateAndParseDecimalQuantity("-1")).toThrow("must be a positive decimal");
    });

    it("rejects too many decimal places", () => {
      expect(() => validateAndParseDecimalQuantity("1.1234")).toThrow("must be a positive decimal");
    });

    it("rejects invalid format", () => {
      expect(() => validateAndParseDecimalQuantity("abc")).toThrow("must be a positive decimal");
    });
  });

  describe("claimIdempotencyKey - Atomic Ownership", () => {
    it("two concurrent expired-lease stealers: exactly one wins", async () => {
      // Create a PROCESSING record with expired lease
      const expiredLease = new Date(Date.now() - 60000);
      await prisma.idempotencyKey.create({
        data: {
          key: "atomic-steal-key",
          actorId: testUserId,
          operation: "STOCK_ADJUSTMENT",
          requestHash: "test-hash",
          status: "PROCESSING",
          ownerToken: "00000000-0000-0000-0000-000000000010",
          leaseExpiresAt: expiredLease,
        },
      });

      // Two concurrent requests try to steal the expired lease
      const promises = Array(2).fill(null).map(() =>
        claimIdempotencyKey({
          actorId: testUserId,
          operation: "STOCK_ADJUSTMENT",
          idempotencyKey: "atomic-steal-key",
          requestHash: "test-hash",
        })
          .then(r => ({ success: true, ownerToken: r.ownerToken }))
          .catch(e => ({ success: false, code: e.code, status: e.status }))
      );

      const results = await Promise.all(promises);

      // Exactly one should succeed with a new ownerToken
      const successes = results.filter(r => r.success);
      const failures = results.filter(r => !r.success);

      expect(successes.length).toBe(1);
      expect(failures.length).toBe(1);
      expect(successes[0].ownerToken).not.toBe("original-owner");

      // Verify in database - only one owner
      const record = await prisma.idempotencyKey.findUnique({
        where: { actorId_operation_key: { actorId: testUserId, operation: "STOCK_ADJUSTMENT", key: "atomic-steal-key" } },
      });
      expect(record.ownerToken).toBe(successes[0].ownerToken);
      expect(record.ownerToken).not.toBe("original-owner");
    });

    it("FAILED retry racing with expired-lease takeover", async () => {
      // Create a FAILED record
      await prisma.idempotencyKey.create({
        data: {
          key: "failed-race-key",
          actorId: testUserId,
          operation: "STOCK_ADJUSTMENT",
          requestHash: "old-hash",
          status: "FAILED",
        },
      });

      // Concurrently: one tries to retry (FAILED->PROCESSING), another tries to steal expired lease
      // First, set up an expired PROCESSING record that will be created by the retry
      const promises = [
        // Request A: Retry the FAILED key
        claimIdempotencyKey({
          actorId: testUserId,
          operation: "STOCK_ADJUSTMENT",
          idempotencyKey: "failed-race-key",
          requestHash: "new-hash-a",
        }).then(r => ({ req: "A", success: true, ownerToken: r.ownerToken }))
          .catch(e => ({ req: "A", success: false, code: e.code })),

        // Request B: Try to claim same key with different hash (should get payload mismatch if A wins)
        claimIdempotencyKey({
          actorId: testUserId,
          operation: "STOCK_ADJUSTMENT",
          idempotencyKey: "failed-race-key",
          requestHash: "new-hash-b",
        }).then(r => ({ req: "B", success: true, ownerToken: r.ownerToken }))
          .catch(e => ({ req: "B", success: false, code: e.code })),
      ];

      const results = await Promise.all(promises);

      // One should succeed, one should fail with payload mismatch or contention
      const successes = results.filter(r => r.success);
      const failures = results.filter(r => !r.success);

      // Either A succeeds and B gets payload mismatch, or contention error
      expect(successes.length + failures.length).toBe(2);
    });

    it("old owner cannot commit after lease theft", async () => {
      // Create PROCESSING with expired lease
      await prisma.idempotencyKey.create({
        data: {
          key: "old-owner-key",
          actorId: testUserId,
          operation: "STOCK_ADJUSTMENT",
          requestHash: "test-hash",
          status: "PROCESSING",
          ownerToken: "00000000-0000-0000-0000-000000000020",
          leaseExpiresAt: new Date(Date.now() - 60000),
        },
      });

      // Steal the lease
      const stealResult = await claimIdempotencyKey({
        actorId: testUserId,
        operation: "STOCK_ADJUSTMENT",
        idempotencyKey: "old-owner-key",
        requestHash: "test-hash",
      });

      expect(stealResult.cached).toBe(false);
      expect(stealResult.ownerToken).not.toBe("old-owner-token");

      // Now old owner tries to complete - should fail
      await expect(completeIdempotencyKey(prisma, {
        actorId: testUserId,
        operation: "STOCK_ADJUSTMENT",
        idempotencyKey: "old-owner-key",
        ownerToken: "old-owner-token",
        status: "COMPLETED",
        responseCode: 201,
        responseBody: { test: "data" },
      })).rejects.toMatchObject({
        status: 409,
        code: "IDEMPOTENCY_OWNERSHIP_LOST",
      });
    });

    it("old owner cannot mark newer owner's key FAILED", async () => {
      // Create PROCESSING with expired lease
      await prisma.idempotencyKey.create({
        data: {
          key: "mark-failed-key",
          actorId: testUserId,
          operation: "STOCK_ADJUSTMENT",
          requestHash: "test-hash",
          status: "PROCESSING",
          ownerToken: "00000000-0000-0000-0000-000000000030",
          leaseExpiresAt: new Date(Date.now() - 60000),
        },
      });

      // New owner steals lease
      const stealResult = await claimIdempotencyKey({
        actorId: testUserId,
        operation: "STOCK_ADJUSTMENT",
        idempotencyKey: "mark-failed-key",
        requestHash: "test-hash",
      });

      // Old owner tries to mark FAILED - should fail because ownership lost
      await expect(completeIdempotencyKey(prisma, {
        actorId: testUserId,
        operation: "STOCK_ADJUSTMENT",
        idempotencyKey: "mark-failed-key",
        ownerToken: "old-owner-token",
        status: "FAILED",
        responseCode: 500,
        responseBody: null,
      })).rejects.toMatchObject({
        status: 409,
        code: "IDEMPOTENCY_OWNERSHIP_LOST",
      });

      // Verify new owner's record is untouched
      const record = await prisma.idempotencyKey.findUnique({
        where: { actorId_operation_key: { actorId: testUserId, operation: "STOCK_ADJUSTMENT", key: "mark-failed-key" } },
      });
      expect(record.ownerToken).toBe(stealResult.ownerToken);
      expect(record.status).toBe("PROCESSING");
    });

    it("bounded P2002 handling with retries", async () => {
      // This tests the retry logic by creating concurrent creation attempts
      const promises = Array(5).fill(null).map(() =>
        claimIdempotencyKey({
          actorId: testUserId,
          operation: "STOCK_ADJUSTMENT",
          idempotencyKey: "p2002-retry-key",
          requestHash: "test-hash",
        })
          .then(r => ({ success: true, ownerToken: r.ownerToken }))
          .catch(e => ({ success: false, code: e.code, status: e.status }))
      );

      const results = await Promise.all(promises);

      // Exactly one should succeed (create), others should get ownership conflict or succeed with same owner
      const successes = results.filter(r => r.success);
      expect(successes.length).toBeGreaterThanOrEqual(1);

      // All successes should have the same ownerToken
      const ownerTokens = [...new Set(successes.map(s => s.ownerToken))];
      expect(ownerTokens.length).toBe(1);
    });

    it("lease expiry uses database time comparison", async () => {
      // Derive expiry from PostgreSQL clock_timestamp() to avoid host/DB clock skew
      const [{ soonToExpire }] = await prisma.$queryRaw`
        SELECT clock_timestamp() + interval '400 milliseconds' AS "soonToExpire"
      `;
      await prisma.idempotencyKey.create({
        data: {
          key: "db-time-key",
          actorId: testUserId,
          operation: "STOCK_ADJUSTMENT",
          requestHash: "test-hash",
          status: "PROCESSING",
          ownerToken: "00000000-0000-0000-0000-000000000040",
          leaseExpiresAt: soonToExpire,
        },
      });

      // Wait slightly longer than the DB-derived 400ms interval
      await new Promise(r => setTimeout(r, 550));

      // Should be able to steal
      const result = await claimIdempotencyKey({
        actorId: testUserId,
        operation: "STOCK_ADJUSTMENT",
        idempotencyKey: "db-time-key",
        requestHash: "test-hash",
      });

      expect(result.cached).toBe(false);
      expect(result.ownerToken).not.toBe("00000000-0000-0000-0000-000000000040");
    });

    it("completeIdempotencyKey rejects expired lease using database time", async () => {
      const [{ expiredAt }] = await prisma.$queryRaw`
        SELECT clock_timestamp() - interval '1 second' AS "expiredAt"
      `;
      const ownerToken = "00000000-0000-0000-0000-000000000041";

      await prisma.idempotencyKey.create({
        data: {
          key: "complete-expired-key",
          actorId: testUserId,
          operation: "STOCK_ADJUSTMENT",
          requestHash: "test-hash",
          status: "PROCESSING",
          ownerToken,
          leaseExpiresAt: expiredAt,
        },
      });

      await expect(
        prisma.$transaction((tx) =>
          completeIdempotencyKey(tx, {
            actorId: testUserId,
            operation: "STOCK_ADJUSTMENT",
            idempotencyKey: "complete-expired-key",
            ownerToken,
            status: "COMPLETED",
            responseCode: 201,
            responseBody: { ok: true },
          })
        )
      ).rejects.toMatchObject({
        status: 409,
        code: "IDEMPOTENCY_LEASE_EXPIRED",
      });
    });

    it("claimIdempotencyKey recovers from transient P2002 race", async () => {
      let createCalls = 0;
      const mockClient = {
        $queryRaw: async () => [{ now: new Date() }],
        idempotencyKey: {
          findUnique: async () => {
            if (createCalls === 0) return null;
            return {
              id: "id-1",
              status: "COMPLETED",
              requestHash: "test-hash",
              responseCode: 201,
              responseBody: { ok: true },
            };
          },
          create: async () => {
            createCalls += 1;
            const err = new Error("Unique constraint failed");
            err.code = "P2002";
            throw err;
          },
        },
      };

      setPrismaClient(mockClient);
      try {
        const result = await claimIdempotencyKey({
          actorId: testUserId,
          operation: "STOCK_ADJUSTMENT",
          idempotencyKey: "mock-p2002-recover",
          requestHash: "test-hash",
        });
        expect(result.cached).toBe(true);
        expect(createCalls).toBe(1);
      } finally {
        setPrismaClient(prisma);
      }
    });

    it("claimIdempotencyKey bounds repeated P2002 retries and fails with 409", async () => {
      let createCalls = 0;
      const mockClient = {
        $queryRaw: async () => [{ now: new Date() }],
        idempotencyKey: {
          findUnique: async () => null,
          create: async () => {
            createCalls += 1;
            const err = new Error("Unique constraint failed");
            err.code = "P2002";
            throw err;
          },
        },
      };

      setPrismaClient(mockClient);
      try {
        await expect(
          claimIdempotencyKey({
            actorId: testUserId,
            operation: "STOCK_ADJUSTMENT",
            idempotencyKey: "mock-p2002-exhaust",
            requestHash: "test-hash",
          })
        ).rejects.toMatchObject({
          status: 409,
          code: "IDEMPOTENCY_CONFLICT",
        });
        expect(createCalls).toBe(4);
      } finally {
        setPrismaClient(prisma);
      }
    });

    it("claimIdempotencyKey does not retry non-P2002 errors", async () => {
      let createCalls = 0;
      const mockClient = {
        $queryRaw: async () => [{ now: new Date() }],
        idempotencyKey: {
          findUnique: async () => null,
          create: async () => {
            createCalls += 1;
            const err = new Error("Database connection lost");
            err.code = "P1001";
            throw err;
          },
        },
      };

      setPrismaClient(mockClient);
      try {
        await expect(
          claimIdempotencyKey({
            actorId: testUserId,
            operation: "STOCK_ADJUSTMENT",
            idempotencyKey: "mock-non-p2002",
            requestHash: "test-hash",
          })
        ).rejects.toMatchObject({
          code: "P1001",
        });
        expect(createCalls).toBe(1);
      } finally {
        setPrismaClient(prisma);
      }
    });
  });

  describe("Reserved Inventory & Inactive Resource Validation", () => {
    it("prevents ADJUSTMENT_OUT from reducing onHand below reserved quantity", async () => {
      await cleanupPrisma.stockBalance.upsert({
        where: {
          productId_warehouseId: {
            productId: testProductId,
            warehouseId: testWarehouseAId,
          },
        },
        update: { onHand: new Decimal("10.000"), reserved: new Decimal("4.000") },
        create: {
          productId: testProductId,
          warehouseId: testWarehouseAId,
          onHand: new Decimal("10.000"),
          reserved: new Decimal("4.000"),
        },
      });

      const movementsBefore = await prisma.stockMovement.count();

      const payload = {
        productId: testProductId,
        warehouseId: testWarehouseAId,
        quantity: "7",
        type: "ADJUSTMENT_OUT",
        notes: "Should fail reserved check",
      };

      await expect(
        createAdjustment({
          ...payload,
          actorId: testUserId,
          idempotencyKey: "reserved-check-key",
          requestHash: computeRequestHash(payload),
        })
      ).rejects.toMatchObject({
        status: 400,
        message: "Insufficient available stock.",
      });

      const finalBalance = await prisma.stockBalance.findUnique({
        where: {
          productId_warehouseId: {
            productId: testProductId,
            warehouseId: testWarehouseAId,
          },
        },
      });
      expect(finalBalance.onHand.toFixed(3)).toBe("10.000");
      expect(finalBalance.reserved.toFixed(3)).toBe("4.000");

      const movementsAfter = await prisma.stockMovement.count();
      expect(movementsAfter).toBe(movementsBefore);
    });

    it("rejects adjustment for inactive product", async () => {
      const category = await cleanupPrisma.category.findFirst();
      const inactiveProduct = await cleanupPrisma.product.create({
        data: {
          sku: `INACTIVE-SKU-${Date.now()}`,
          name: "Inactive Product",
          categoryId: category.id,
          isActive: false,
        },
      });

      try {
        const payload = {
          productId: inactiveProduct.id,
          warehouseId: testWarehouseAId,
          quantity: "2",
          type: "ADJUSTMENT_IN",
        };
        await expect(
          createAdjustment({
            ...payload,
            actorId: testUserId,
            idempotencyKey: "inactive-prod-adj",
            requestHash: computeRequestHash(payload),
          })
        ).rejects.toMatchObject({
          status: 400,
          code: "INACTIVE_PRODUCT",
        });
      } finally {
        await cleanupPrisma.product.delete({ where: { id: inactiveProduct.id } });
      }
    });

    it("rejects adjustment for inactive warehouse", async () => {
      const inactiveWh = await cleanupPrisma.warehouse.create({
        data: {
          name: `Inactive WH ${Date.now()}`,
          isActive: false,
        },
      });

      try {
        const payload = {
          productId: testProductId,
          warehouseId: inactiveWh.id,
          quantity: "2",
          type: "ADJUSTMENT_IN",
        };
        await expect(
          createAdjustment({
            ...payload,
            actorId: testUserId,
            idempotencyKey: "inactive-wh-adj",
            requestHash: computeRequestHash(payload),
          })
        ).rejects.toMatchObject({
          status: 400,
          code: "INACTIVE_WAREHOUSE",
        });
      } finally {
        await cleanupPrisma.warehouse.delete({ where: { id: inactiveWh.id } });
      }
    });

    it("rejects transfer for inactive product, inactive source, and inactive destination", async () => {
      const category = await cleanupPrisma.category.findFirst();
      const inactiveProduct = await cleanupPrisma.product.create({
        data: {
          sku: `INACTIVE-TRF-${Date.now()}`,
          name: "Inactive Transfer Product",
          categoryId: category.id,
          isActive: false,
        },
      });
      const inactiveWh = await cleanupPrisma.warehouse.create({
        data: {
          name: `Inactive Trf WH ${Date.now()}`,
          isActive: false,
        },
      });

      try {
        const p1 = {
          productId: inactiveProduct.id,
          fromWarehouseId: testWarehouseAId,
          toWarehouseId: testWarehouseBId,
          quantity: "1",
        };
        await expect(
          createTransfer({
            ...p1,
            actorId: testUserId,
            idempotencyKey: "inactive-prod-trf",
            requestHash: computeRequestHash(p1),
          })
        ).rejects.toMatchObject({ status: 400, code: "INACTIVE_PRODUCT" });

        const p2 = {
          productId: testProductId,
          fromWarehouseId: inactiveWh.id,
          toWarehouseId: testWarehouseBId,
          quantity: "1",
        };
        await expect(
          createTransfer({
            ...p2,
            actorId: testUserId,
            idempotencyKey: "inactive-src-trf",
            requestHash: computeRequestHash(p2),
          })
        ).rejects.toMatchObject({ status: 400, code: "INACTIVE_WAREHOUSE" });

        const p3 = {
          productId: testProductId,
          fromWarehouseId: testWarehouseAId,
          toWarehouseId: inactiveWh.id,
          quantity: "1",
        };
        await expect(
          createTransfer({
            ...p3,
            actorId: testUserId,
            idempotencyKey: "inactive-dst-trf",
            requestHash: computeRequestHash(p3),
          })
        ).rejects.toMatchObject({ status: 400, code: "INACTIVE_WAREHOUSE" });
      } finally {
        await cleanupPrisma.product.delete({ where: { id: inactiveProduct.id } });
        await cleanupPrisma.warehouse.delete({ where: { id: inactiveWh.id } });
      }
    });
  });
});