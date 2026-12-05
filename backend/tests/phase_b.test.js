import { describe, it, expect, beforeAll } from "@jest/globals";
import request from "supertest";
import { cleanupPrisma } from "./setup.js";
import { hashPassword } from "../src/utils/password.js";
import app from "../src/app.js";

describe("Phase B Security & Governance Features", () => {
  let adminUser;
  let warehouseUser;
  let category;
  let product;
  let warehouse;

  beforeAll(async () => {
    const [adminRole, warehouseRole] = await Promise.all([
      cleanupPrisma.role.findUnique({ where: { name: "Admin" } }),
      cleanupPrisma.role.findUnique({ where: { name: "Warehouse" } }),
    ]);

    const passwordHash = await hashPassword("PhaseBTestPass#2026");

    adminUser = await cleanupPrisma.user.upsert({
      where: { email: "phaseb-admin@nexora.test" },
      update: { passwordHash, isActive: true, roleId: adminRole.id },
      create: {
        fullName: "Phase B Admin",
        email: "phaseb-admin@nexora.test",
        passwordHash,
        roleId: adminRole.id,
      },
    });

    warehouseUser = await cleanupPrisma.user.upsert({
      where: { email: "phaseb-wh@nexora.test" },
      update: { passwordHash, isActive: true, roleId: warehouseRole.id },
      create: {
        fullName: "Phase B Warehouse",
        email: "phaseb-wh@nexora.test",
        passwordHash,
        roleId: warehouseRole.id,
      },
    });

    category = await cleanupPrisma.category.upsert({
      where: { name: "Phase B Category" },
      update: {},
      create: { name: "Phase B Category" },
    });

    product = await cleanupPrisma.product.upsert({
      where: { sku: "PB-SKU-001" },
      update: { isActive: true },
      create: {
        sku: "PB-SKU-001",
        name: "Phase B Product",
        categoryId: category.id,
        unitPrice: "50.00",
        costPrice: "30.00",
      },
    });

    warehouse = await cleanupPrisma.warehouse.upsert({
      where: { name: "Phase B Warehouse" },
      update: { isActive: true },
      create: { name: "Phase B Warehouse", location: "Test Bay" },
    });
  });

  it("rotates refresh tokens and revokes both access JTI and refresh token on logout", async () => {
    const loginRes = await request(app).post("/api/auth/login").send({
      email: adminUser.email,
      password: "PhaseBTestPass#2026",
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.accessToken).toBeTruthy();
    expect(loginRes.body.data.refreshToken).toBeTruthy();

    const firstAccess = loginRes.body.data.accessToken;
    const firstRefresh = loginRes.body.data.refreshToken;

    const refreshRes = await request(app)
      .post("/api/auth/refresh")
      .send({ refreshToken: firstRefresh });

    expect(refreshRes.status).toBe(200);
    const secondAccess = refreshRes.body.data.accessToken;
    const secondRefresh = refreshRes.body.data.refreshToken;
    expect(secondAccess).toBeTruthy();
    expect(secondRefresh).toBeTruthy();
    expect(secondRefresh).not.toBe(firstRefresh);

    // Reusing rotated refresh token must fail
    const reuseRes = await request(app)
      .post("/api/auth/refresh")
      .send({ refreshToken: firstRefresh });
    expect(reuseRes.status).toBe(401);

    // Logout revokes current access JTI and secondRefresh
    const logoutRes = await request(app)
      .post("/api/auth/logout")
      .set("Authorization", `Bearer ${secondAccess}`)
      .send({ refreshToken: secondRefresh });
    expect(logoutRes.status).toBe(200);

    // Revoked access token must be rejected
    const meAfterLogout = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${secondAccess}`);
    expect(meAfterLogout.status).toBe(401);

    // Revoked refresh token must be rejected
    const refreshAfterLogout = await request(app)
      .post("/api/auth/refresh")
      .send({ refreshToken: secondRefresh });
    expect(refreshAfterLogout.status).toBe(401);

    // First access token was not logged out directly, still works or clean
    expect(firstAccess).toBeTruthy();
  });

  it("enforces StockAdjustment approval workflow and single-FK stock_movements CHECK constraint", async () => {
    const [whLogin, adminLogin] = await Promise.all([
      request(app)
        .post("/api/auth/login")
        .send({ email: warehouseUser.email, password: "PhaseBTestPass#2026" }),
      request(app)
        .post("/api/auth/login")
        .send({ email: adminUser.email, password: "PhaseBTestPass#2026" }),
    ]);

    const whToken = whLogin.body.data.accessToken;
    const adminToken = adminLogin.body.data.accessToken;

    // Warehouse cannot directly post stock adjustments (403)
    const directRes = await request(app)
      .post("/api/inventory/adjustments")
      .set("Authorization", `Bearer ${whToken}`)
      .set("X-Idempotency-Key", "pb-wh-direct-block")
      .send({
        productId: product.id,
        warehouseId: warehouse.id,
        type: "ADJUSTMENT_IN",
        quantity: "5.000",
        notes: "Direct attempt",
      });
    expect(directRes.status).toBe(403);

    // Warehouse submits PENDING adjustment request
    const reqRes = await request(app)
      .post("/api/inventory/adjustments/requests")
      .set("Authorization", `Bearer ${whToken}`)
      .send({
        productId: product.id,
        warehouseId: warehouse.id,
        type: "ADJUSTMENT_IN",
        quantity: "5.000",
        notes: "Cycle count request",
      });

    expect(reqRes.status).toBe(201);
    expect(reqRes.body.data.status).toBe("PENDING");
    const adjId = reqRes.body.data.id;

    // Warehouse cannot approve its own request (403)
    const forbiddenApprove = await request(app)
      .post(`/api/inventory/adjustments/${adjId}/approve`)
      .set("Authorization", `Bearer ${whToken}`);
    expect(forbiddenApprove.status).toBe(403);

    // Admin requester cannot self-approve or self-reject (403)
    const selfReqRes = await request(app)
      .post("/api/inventory/adjustments/requests")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        productId: product.id,
        warehouseId: warehouse.id,
        type: "ADJUSTMENT_IN",
        quantity: "2.000",
        notes: "Admin self request",
      });
    expect(selfReqRes.status).toBe(201);
    const selfAdjId = selfReqRes.body.data.id;

    const selfApprove = await request(app)
      .post(`/api/inventory/adjustments/${selfAdjId}/approve`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(selfApprove.status).toBe(403);

    const selfReject = await request(app)
      .post(`/api/inventory/adjustments/${selfAdjId}/reject`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(selfReject.status).toBe(403);

    // Admin approves request -> updates balance and creates movement linked to stockAdjustmentId
    const approveRes = await request(app)
      .post(`/api/inventory/adjustments/${adjId}/approve`)
      .set("Authorization", `Bearer ${adminToken}`);

    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe("APPROVED");

    const linkedMovement = await cleanupPrisma.stockMovement.findFirst({
      where: { stockAdjustmentId: adjId },
    });
    expect(linkedMovement).not.toBeNull();
    expect(linkedMovement.purchaseReceiptItemId).toBeNull();
    expect(linkedMovement.salesOrderItemId).toBeNull();

    // Direct invalid stock_movements row with 0 FKs must be rejected by PostgreSQL CHECK constraint
    await expect(
      cleanupPrisma.$executeRawUnsafe(
        `INSERT INTO stock_movements (id, "productId", "warehouseId", type, quantity) VALUES (gen_random_uuid(), '${product.id}', '${warehouse.id}', 'ADJUSTMENT_IN', 1)`
      )
    ).rejects.toThrow();
  });

  it("returns scoped user.permissions and omits purchasing metrics from Sales dashboard summary", async () => {
    const salesRole = await cleanupPrisma.role.findUnique({ where: { name: "Sales" } });
    const passwordHash = await hashPassword("PhaseBTestPass#2026");
    const salesUser = await cleanupPrisma.user.upsert({
      where: { email: "phaseb-sales@nexora.test" },
      update: { passwordHash, isActive: true, roleId: salesRole.id },
      create: {
        fullName: "Phase B Sales",
        email: "phaseb-sales@nexora.test",
        passwordHash,
        roleId: salesRole.id,
      },
    });

    const [salesLogin, adminLogin] = await Promise.all([
      request(app)
        .post("/api/auth/login")
        .send({ email: salesUser.email, password: "PhaseBTestPass#2026" }),
      request(app)
        .post("/api/auth/login")
        .send({ email: adminUser.email, password: "PhaseBTestPass#2026" }),
    ]);

    expect(salesLogin.status).toBe(200);
    const salesPerms = salesLogin.body.data.user.permissions;
    expect(Array.isArray(salesPerms)).toBe(true);
    expect(salesPerms).toContain("sales.orders.view");
    expect(salesPerms).toContain("reports.sales.export");
    expect(salesPerms).not.toContain("reports.stock.export");
    expect(salesPerms).not.toContain("purchasing.orders.view");
    expect(salesPerms).not.toContain("dashboard.purchasing.view");

    const [salesDash, adminDash] = await Promise.all([
      request(app)
        .get("/api/dashboard/summary")
        .set("Authorization", `Bearer ${salesLogin.body.data.accessToken}`),
      request(app)
        .get("/api/dashboard/summary")
        .set("Authorization", `Bearer ${adminLogin.body.data.accessToken}`),
    ]);

    expect(salesDash.status).toBe(200);
    expect(salesDash.body.data.suppliersCount).toBeUndefined();
    expect(salesDash.body.data.pendingPurchaseOrders).toBeUndefined();
    expect(salesDash.body.data.pendingSalesOrders).toBeDefined();

    expect(adminDash.status).toBe(200);
    expect(adminDash.body.data.suppliersCount).toBeDefined();
    expect(adminDash.body.data.pendingPurchaseOrders).toBeDefined();
  });
});
