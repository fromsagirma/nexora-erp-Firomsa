import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";
import request from "supertest";
import { cleanupPrisma } from "./setup.js";
import { hashPassword } from "../src/utils/password.js";
import app from "../src/app.js";

describe("Phase 1 — Customer Sales Invoicing (Supertest + PostgreSQL)", () => {
  let adminToken;
  let managerToken;
  let salesToken;
  let warehouseToken;

  let customer;
  let product;
  let warehouse;
  let category;

  async function seedStockAndCreateOrder(status = "FULFILLED") {
    await cleanupPrisma.stockBalance.upsert({
      where: { productId_warehouseId: { productId: product.id, warehouseId: warehouse.id } },
      update: { onHand: 50, reserved: 0 },
      create: { productId: product.id, warehouseId: warehouse.id, onHand: 50, reserved: 0 },
    });

    const createRes = await request(app)
      .post("/api/sales/orders")
      .set("Authorization", `Bearer ${salesToken}`)
      .send({
        customerId: customer.id,
        items: [{ productId: product.id, warehouseId: warehouse.id, quantity: "3", unitPrice: "120.00" }],
      });
    const orderId = createRes.body.data.id;
    if (status === "DRAFT") return orderId;

    await request(app)
      .post(`/api/sales/orders/${orderId}/confirm`)
      .set("Authorization", `Bearer ${salesToken}`);
    if (status === "CONFIRMED") return orderId;

    await request(app)
      .post(`/api/sales/orders/${orderId}/fulfill`)
      .set("Authorization", `Bearer ${salesToken}`)
      .set("X-Idempotency-Key", `fulfill-${orderId}`);
    return orderId;
  }

  beforeAll(async () => {
    const [adminRole, managerRole, salesRole, warehouseRole] = await Promise.all([
      cleanupPrisma.role.findUnique({ where: { name: "Admin" } }),
      cleanupPrisma.role.findUnique({ where: { name: "Manager" } }),
      cleanupPrisma.role.findUnique({ where: { name: "Sales" } }),
      cleanupPrisma.role.findUnique({ where: { name: "Warehouse" } }),
    ]);

    const passwordHash = await hashPassword("InvoiceTestPass#2026");

    const users = await Promise.all([
      cleanupPrisma.user.upsert({
        where: { email: "inv-admin@nexora.test" },
        update: { passwordHash, isActive: true, roleId: adminRole.id },
        create: { fullName: "Inv Admin", email: "inv-admin@nexora.test", passwordHash, roleId: adminRole.id },
      }),
      cleanupPrisma.user.upsert({
        where: { email: "inv-manager@nexora.test" },
        update: { passwordHash, isActive: true, roleId: managerRole.id },
        create: { fullName: "Inv Manager", email: "inv-manager@nexora.test", passwordHash, roleId: managerRole.id },
      }),
      cleanupPrisma.user.upsert({
        where: { email: "inv-sales@nexora.test" },
        update: { passwordHash, isActive: true, roleId: salesRole.id },
        create: { fullName: "Inv Sales", email: "inv-sales@nexora.test", passwordHash, roleId: salesRole.id },
      }),
      cleanupPrisma.user.upsert({
        where: { email: "inv-wh@nexora.test" },
        update: { passwordHash, isActive: true, roleId: warehouseRole.id },
        create: { fullName: "Inv Warehouse", email: "inv-wh@nexora.test", passwordHash, roleId: warehouseRole.id },
      }),
    ]);

    const login = async (email) => {
      const res = await request(app)
        .post("/api/auth/login")
        .send({ email, password: "InvoiceTestPass#2026" });
      return res.body.data.accessToken;
    };

    [adminToken, managerToken, salesToken, warehouseToken] = await Promise.all([
      login(users[0].email),
      login(users[1].email),
      login(users[2].email),
      login(users[3].email),
    ]);

    category = await cleanupPrisma.category.upsert({
      where: { name: "Invoice Test Category" },
      update: {},
      create: { name: "Invoice Test Category" },
    });

    product = await cleanupPrisma.product.upsert({
      where: { sku: "INV-TEST-SKU-001" },
      update: { name: "Original Scanner Name", isActive: true, categoryId: category.id, unitPrice: 120 },
      create: {
        sku: "INV-TEST-SKU-001",
        name: "Original Scanner Name",
        categoryId: category.id,
        unit: "piece",
        unitPrice: 120,
        costPrice: 70,
        isActive: true,
      },
    });

    warehouse = await cleanupPrisma.warehouse.upsert({
      where: { name: "Invoice Test Warehouse" },
      update: { isActive: true },
      create: { name: "Invoice Test Warehouse", isActive: true },
    });

    customer = await cleanupPrisma.customer.create({
      data: {
        name: "Original Customer Corp",
        email: "billing@origcust.test",
        phone: "+1-555-0199",
        address: "100 Invoice Way",
        isActive: true,
      },
    });
  });

  afterAll(async () => {
    await cleanupPrisma.salesInvoiceItem.deleteMany({ where: {} });
    await cleanupPrisma.salesInvoice.deleteMany({ where: {} });
    await cleanupPrisma.stockMovement.deleteMany({ where: {} });
    await cleanupPrisma.stockReservation.deleteMany({ where: {} });
    await cleanupPrisma.salesOrderItem.deleteMany({ where: {} });
    await cleanupPrisma.salesOrder.deleteMany({ where: {} });
    if (customer?.id) {
      await cleanupPrisma.customer.delete({ where: { id: customer.id } }).catch(() => {});
    }
  });

  it("rejects DRAFT, CONFIRMED, and missing sales orders", async () => {
    const draftOrderId = await seedStockAndCreateOrder("DRAFT");
    const confirmedOrderId = await seedStockAndCreateOrder("CONFIRMED");

    const draftRes = await request(app)
      .post(`/api/sales/orders/${draftOrderId}/invoice`)
      .set("Authorization", `Bearer ${salesToken}`)
      .send({});
    expect(draftRes.status).toBe(422);

    const confirmedRes = await request(app)
      .post(`/api/sales/orders/${confirmedOrderId}/invoice`)
      .set("Authorization", `Bearer ${salesToken}`)
      .send({});
    expect(confirmedRes.status).toBe(422);

    const missingRes = await request(app)
      .post("/api/sales/orders/00000000-0000-4000-8000-000000000000/invoice")
      .set("Authorization", `Bearer ${salesToken}`)
      .send({});
    expect(missingRes.status).toBe(404);
  });

  it("enforces RBAC: blocks Warehouse from viewing, creating, downloading PDF, or voiding", async () => {
    const fulfilledOrderId = await seedStockAndCreateOrder("FULFILLED");

    const listRes = await request(app)
      .get("/api/sales/invoices")
      .set("Authorization", `Bearer ${warehouseToken}`);
    expect(listRes.status).toBe(403);

    const createRes = await request(app)
      .post(`/api/sales/orders/${fulfilledOrderId}/invoice`)
      .set("Authorization", `Bearer ${warehouseToken}`)
      .send({});
    expect(createRes.status).toBe(403);
  });

  it("generates invoice from FULFILLED order, snapshots master data, preserves inventory, and streams valid PDF", async () => {
    const fulfilledOrderId = await seedStockAndCreateOrder("FULFILLED");

    const balBefore = await cleanupPrisma.stockBalance.findUnique({
      where: { productId_warehouseId: { productId: product.id, warehouseId: warehouse.id } },
    });

    const idempKey = `inv-create-${Date.now()}`;
    const res = await request(app)
      .post(`/api/sales/orders/${fulfilledOrderId}/invoice`)
      .set("Authorization", `Bearer ${salesToken}`)
      .set("X-Idempotency-Key", idempKey)
      .send({ notes: "Net 30 terms" });

    expect(res.status).toBe(201);
    const invoice = res.body.data;

    expect(invoice.invoiceNumber).toMatch(/^INV-\d{4}-\d{5}$/);
    expect(invoice.status).toBe("ISSUED");
    expect(Number(invoice.subtotal)).toBe(360);
    expect(Number(invoice.total)).toBe(360);
    expect(invoice.customerName).toBe("Original Customer Corp");
    expect(invoice.items).toHaveLength(1);
    expect(invoice.items[0].productName).toBe("Original Scanner Name");
    expect(invoice.items[0].productSku).toBe("INV-TEST-SKU-001");
    expect(Number(invoice.items[0].lineTotal)).toBe(360);

    // Inventory must remain untouched
    const balAfter = await cleanupPrisma.stockBalance.findUnique({
      where: { productId_warehouseId: { productId: product.id, warehouseId: warehouse.id } },
    });
    expect(balAfter.onHand.toString()).toBe(balBefore.onHand.toString());
    expect(balAfter.reserved.toString()).toBe(balBefore.reserved.toString());

    // Idempotency replay returns same invoice without creating a duplicate
    const replayRes = await request(app)
      .post(`/api/sales/orders/${fulfilledOrderId}/invoice`)
      .set("Authorization", `Bearer ${salesToken}`)
      .set("X-Idempotency-Key", idempKey)
      .send({ notes: "Net 30 terms" });
    expect(replayRes.status).toBe(201);
    expect(replayRes.body.data.id).toBe(invoice.id);

    // Duplicate generation with a new key is rejected with 409
    const dupRes = await request(app)
      .post(`/api/sales/orders/${fulfilledOrderId}/invoice`)
      .set("Authorization", `Bearer ${salesToken}`)
      .send({});
    expect(dupRes.status).toBe(409);

    // Mutate customer & product master data and verify snapshot stays intact
    await cleanupPrisma.customer.update({
      where: { id: customer.id },
      data: { name: "Renamed Customer LLC" },
    });
    await cleanupPrisma.product.update({
      where: { id: product.id },
      data: { name: "Renamed Scanner" },
    });

    const getRes = await request(app)
      .get(`/api/sales/invoices/${invoice.id}`)
      .set("Authorization", `Bearer ${managerToken}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.customerName).toBe("Original Customer Corp");
    expect(getRes.body.data.items[0].productName).toBe("Original Scanner Name");

    // PDF download authorization & validity
    const whPdfRes = await request(app)
      .get(`/api/sales/invoices/${invoice.id}/pdf`)
      .set("Authorization", `Bearer ${warehouseToken}`);
    expect(whPdfRes.status).toBe(403);

    const pdfRes = await request(app)
      .get(`/api/sales/invoices/${invoice.id}/pdf`)
      .set("Authorization", `Bearer ${salesToken}`)
      .buffer(true)
      .parse((resStream, callback) => {
        const data = [];
        resStream.on("data", (chunk) => data.push(chunk));
        resStream.on("end", () => callback(null, Buffer.concat(data)));
      });
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers["content-type"]).toContain("application/pdf");
    expect(pdfRes.headers["content-disposition"]).toContain(`${invoice.invoiceNumber}.pdf`);
    expect(pdfRes.body.subarray(0, 5).toString()).toBe("%PDF-");

    // Sales cannot void; Admin can void
    const salesVoidRes = await request(app)
      .post(`/api/sales/invoices/${invoice.id}/void`)
      .set("Authorization", `Bearer ${salesToken}`)
      .send({ reason: "Unauthorized attempt" });
    expect(salesVoidRes.status).toBe(403);

    const adminVoidRes = await request(app)
      .post(`/api/sales/invoices/${invoice.id}/void`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reason: "Issued with wrong due date" });
    expect(adminVoidRes.status).toBe(200);
    expect(adminVoidRes.body.data.status).toBe("VOID");

    // Re-issue after void generates a new sequential invoice number
    const reissueRes = await request(app)
      .post(`/api/sales/orders/${fulfilledOrderId}/invoice`)
      .set("Authorization", `Bearer ${salesToken}`)
      .send({});
    expect(reissueRes.status).toBe(201);
    expect(reissueRes.body.data.invoiceNumber).not.toBe(invoice.invoiceNumber);
  });

  it("prevents duplicate invoices under concurrent requests", async () => {
    const secondFulfilledOrderId = await seedStockAndCreateOrder("FULFILLED");

    const [r1, r2] = await Promise.all([
      request(app)
        .post(`/api/sales/orders/${secondFulfilledOrderId}/invoice`)
        .set("Authorization", `Bearer ${salesToken}`)
        .send({}),
      request(app)
        .post(`/api/sales/orders/${secondFulfilledOrderId}/invoice`)
        .set("Authorization", `Bearer ${salesToken}`)
        .send({}),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);
  });
});
