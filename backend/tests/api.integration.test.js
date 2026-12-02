import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";
import request from "supertest";
import { cleanupPrisma } from "./setup.js";
import { hashPassword } from "../src/utils/password.js";
import app from "../src/app.js";

describe("HTTP API Integration (Supertest)", () => {
  let adminToken;
  let salesToken;
  let adminUser;
  let salesUser;
  let product;
  let warehouse;
  let category;

  beforeAll(async () => {
    const [adminRole, salesRole] = await Promise.all([
      cleanupPrisma.role.findUnique({ where: { name: "Admin" } }),
      cleanupPrisma.role.findUnique({ where: { name: "Sales" } }),
    ]);

    const passwordHash = await hashPassword("SuperTestPass#2026");

    adminUser = await cleanupPrisma.user.upsert({
      where: { email: "http-admin@nexora.test" },
      update: { passwordHash, isActive: true, roleId: adminRole.id },
      create: {
        fullName: "HTTP Test Admin",
        email: "http-admin@nexora.test",
        passwordHash,
        roleId: adminRole.id,
      },
    });

    salesUser = await cleanupPrisma.user.upsert({
      where: { email: "http-sales@nexora.test" },
      update: { passwordHash, isActive: true, roleId: salesRole.id },
      create: {
        fullName: "HTTP Test Sales",
        email: "http-sales@nexora.test",
        passwordHash,
        roleId: salesRole.id,
      },
    });

    category = await cleanupPrisma.category.upsert({
      where: { name: "HTTP Test Category" },
      update: {},
      create: { name: "HTTP Test Category" },
    });

    product = await cleanupPrisma.product.upsert({
      where: { sku: "HTTP-SKU-001" },
      update: { isActive: true, categoryId: category.id, reorderLevel: 5 },
      create: {
        sku: "HTTP-SKU-001",
        name: "HTTP Test Product",
        categoryId: category.id,
        unit: "piece",
        unitPrice: 100,
        costPrice: 50,
        reorderLevel: 5,
        isActive: true,
      },
    });

    warehouse = await cleanupPrisma.warehouse.upsert({
      where: { name: "HTTP Test Warehouse" },
      update: { isActive: true },
      create: { name: "HTTP Test Warehouse", isActive: true },
    });
  });

  afterAll(async () => {
    await cleanupPrisma.idempotencyKey.deleteMany({ where: {} });
    await cleanupPrisma.stockMovement.deleteMany({ where: {} });
    await cleanupPrisma.stockReservation.deleteMany({ where: {} });
    await cleanupPrisma.purchaseReceiptItem.deleteMany({ where: {} });
    await cleanupPrisma.purchaseReceipt.deleteMany({ where: {} });
    await cleanupPrisma.purchaseOrderItem.deleteMany({ where: {} });
    await cleanupPrisma.purchaseOrder.deleteMany({ where: {} });
    await cleanupPrisma.salesOrderItem.deleteMany({ where: {} });
    await cleanupPrisma.salesOrder.deleteMany({ where: {} });
    await cleanupPrisma.auditLog.deleteMany({ where: {} });
    await cleanupPrisma.stockBalance.deleteMany({ where: {} });
    await cleanupPrisma.supplier.deleteMany({ where: { name: { startsWith: "HTTP Supplier" } } });
    await cleanupPrisma.customer.deleteMany({ where: { name: { startsWith: "HTTP Customer" } } });
    await cleanupPrisma.product.deleteMany({ where: { id: product.id } });
    await cleanupPrisma.category.deleteMany({ where: { id: category.id } });
    await cleanupPrisma.warehouse.deleteMany({ where: { id: warehouse.id } });
    await cleanupPrisma.user.deleteMany({
      where: { id: { in: [adminUser.id, salesUser.id] } },
    });
  });

  it("enforces authentication (401), login, OpenAPI docs, and RBAC (403)", async () => {
    const healthRes = await request(app).get("/api/health");
    expect(healthRes.status).toBe(200);

    const docsRes = await request(app).get("/api/docs.json");
    expect(docsRes.status).toBe(200);
    expect(docsRes.body.openapi).toBe("3.0.3");

    const unauthRes = await request(app).get("/api/suppliers");
    expect(unauthRes.status).toBe(401);

    const adminLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "http-admin@nexora.test", password: "SuperTestPass#2026" });
    expect(adminLogin.status).toBe(200);
    adminToken = adminLogin.body.data.accessToken;

    const salesLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "http-sales@nexora.test", password: "SuperTestPass#2026" });
    expect(salesLogin.status).toBe(200);
    salesToken = salesLogin.body.data.accessToken;

    // Sales role cannot access Admin-only /api/users or Admin/Manager /api/audit-logs
    const usersForbidden = await request(app)
      .get("/api/users")
      .set("Authorization", `Bearer ${salesToken}`);
    expect(usersForbidden.status).toBe(403);

    const auditForbidden = await request(app)
      .get("/api/audit-logs")
      .set("Authorization", `Bearer ${salesToken}`);
    expect(auditForbidden.status).toBe(403);

    const usersOk = await request(app)
      .get("/api/users")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(usersOk.status).toBe(200);
    expect(Array.isArray(usersOk.body.data.items)).toBe(true);
  });

  it("executes full HTTP Purchasing -> Receiving -> Sales -> Dashboard -> Audit -> CSV -> Logout flow", async () => {
    // 1. Create Supplier
    const supRes = await request(app)
      .post("/api/suppliers")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: `HTTP Supplier ${Date.now()}` });
    expect(supRes.status).toBe(201);
    const supplierId = supRes.body.data.id;

    // 2. Create PO
    const poRes = await request(app)
      .post("/api/purchasing/orders")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        supplierId,
        status: "ORDERED",
        items: [{ productId: product.id, quantityOrdered: "10.000", unitCost: "50.00" }],
      });
    expect(poRes.status).toBe(201);
    const po = poRes.body.data;

    // 3. Receive PO into Warehouse
    const rcptRes = await request(app)
      .post("/api/purchasing/receipts")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("X-Idempotency-Key", `http-rcpt-${po.id}`)
      .send({
        purchaseOrderId: po.id,
        warehouseId: warehouse.id,
        items: [{ purchaseOrderItemId: po.items[0].id, quantityReceived: "10.000" }],
      });
    expect(rcptRes.status).toBe(201);
    expect(rcptRes.body.data.order.status).toBe("FULLY_RECEIVED");

    // 4. Create Customer (Sales role)
    const custRes = await request(app)
      .post("/api/customers")
      .set("Authorization", `Bearer ${salesToken}`)
      .send({ name: `HTTP Customer ${Date.now()}` });
    expect(custRes.status).toBe(201);
    const customerId = custRes.body.data.id;

    // 5. Create Draft Sales Order -> Confirm -> Fulfill
    const soRes = await request(app)
      .post("/api/sales/orders")
      .set("Authorization", `Bearer ${salesToken}`)
      .send({
        customerId,
        items: [
          {
            productId: product.id,
            warehouseId: warehouse.id,
            quantity: "6.000",
            unitPrice: "100.00",
          },
        ],
      });
    expect(soRes.status).toBe(201);
    const soId = soRes.body.data.id;

    const confirmRes = await request(app)
      .post(`/api/sales/orders/${soId}/confirm`)
      .set("Authorization", `Bearer ${salesToken}`);
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.data.status).toBe("CONFIRMED");

    const fulfillRes = await request(app)
      .post(`/api/sales/orders/${soId}/fulfill`)
      .set("Authorization", `Bearer ${salesToken}`)
      .set("X-Idempotency-Key", `http-fulfill-${soId}`);
    expect(fulfillRes.status).toBe(200);
    expect(fulfillRes.body.data.status).toBe("FULFILLED");

    // 6. Dashboard summary & CSV & Audit Logs & Logout
    const dashRes = await request(app)
      .get("/api/dashboard/summary")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(dashRes.status).toBe(200);
    expect(Number(dashRes.body.data.salesTotal)).toBeGreaterThanOrEqual(600);
    expect(Array.isArray(dashRes.body.data.salesSeries)).toBe(true);

    const csvRes = await request(app)
      .get("/api/reports/sales/csv")
      .set("Authorization", `Bearer ${salesToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain("Order ID");

    const auditRes = await request(app)
      .get("/api/audit-logs")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.total).toBeGreaterThanOrEqual(1);

    const logoutRes = await request(app)
      .post("/api/auth/logout")
      .set("Authorization", `Bearer ${salesToken}`);
    expect(logoutRes.status).toBe(200);
  });
});
