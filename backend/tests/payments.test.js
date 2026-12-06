import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";
import request from "supertest";
import { cleanupPrisma } from "./setup.js";
import { hashPassword } from "../src/utils/password.js";
import app from "../src/app.js";

describe("Phase 3 — Customer & Supplier Payment Recording and Settlement", () => {
  let adminToken;
  let managerToken;
  let salesToken;
  let warehouseToken;

  let customer;
  let supplier;
  let product;
  let warehouse;
  let category;

  async function createFulfilledSalesInvoice({ dueDate } = {}) {
    await cleanupPrisma.stockBalance.upsert({
      where: { productId_warehouseId: { productId: product.id, warehouseId: warehouse.id } },
      update: { onHand: 100, reserved: 0 },
      create: { productId: product.id, warehouseId: warehouse.id, onHand: 100, reserved: 0 },
    });

    const soRes = await request(app)
      .post("/api/sales/orders")
      .set("Authorization", `Bearer ${salesToken}`)
      .send({
        customerId: customer.id,
        items: [{ productId: product.id, warehouseId: warehouse.id, quantity: "2", unitPrice: "150.00" }],
      });
    const orderId = soRes.body.data.id;

    await request(app)
      .post(`/api/sales/orders/${orderId}/confirm`)
      .set("Authorization", `Bearer ${salesToken}`);
    await request(app)
      .post(`/api/sales/orders/${orderId}/fulfill`)
      .set("Authorization", `Bearer ${salesToken}`)
      .set("X-Idempotency-Key", `pay-fulfill-${orderId}`);

    const invRes = await request(app)
      .post(`/api/sales/orders/${orderId}/invoice`)
      .set("Authorization", `Bearer ${salesToken}`)
      .send(dueDate ? { invoiceDate: "2020-01-01T00:00:00.000Z", dueDate } : {});
    return invRes.body.data;
  }

  async function createSupplierInvoice({ receiveQty = "10", billQty = "10", billCost = "50.00" } = {}) {
    const poRes = await request(app)
      .post("/api/purchasing/orders")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        supplierId: supplier.id,
        status: "ORDERED",
        items: [{ productId: product.id, quantityOrdered: "10", unitCost: "50.00" }],
      });
    const po = poRes.body.data;
    const poItem = po.items[0];

    await request(app)
      .post("/api/purchasing/receipts")
      .set("Authorization", `Bearer ${warehouseToken}`)
      .set("X-Idempotency-Key", `pay-rcpt-${po.id}`)
      .send({
        purchaseOrderId: po.id,
        warehouseId: warehouse.id,
        items: [{ purchaseOrderItemId: poItem.id, quantityReceived: receiveQty }],
      });

    const sinvRes = await request(app)
      .post("/api/purchasing/invoices")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        supplierId: supplier.id,
        purchaseOrderId: po.id,
        supplierInvoiceNumber: `SUP-PAY-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        items: [{ purchaseOrderItemId: poItem.id, quantityInvoiced: billQty, unitCost: billCost }],
      });
    return sinvRes.body.data;
  }

  beforeAll(async () => {
    const [adminRole, managerRole, salesRole, warehouseRole] = await Promise.all([
      cleanupPrisma.role.findUnique({ where: { name: "Admin" } }),
      cleanupPrisma.role.findUnique({ where: { name: "Manager" } }),
      cleanupPrisma.role.findUnique({ where: { name: "Sales" } }),
      cleanupPrisma.role.findUnique({ where: { name: "Warehouse" } }),
    ]);

    const passwordHash = await hashPassword("PayTestPass#2026");

    const users = await Promise.all([
      cleanupPrisma.user.upsert({
        where: { email: "pay-admin@nexora.test" },
        update: { passwordHash, isActive: true, roleId: adminRole.id },
        create: { fullName: "Pay Admin", email: "pay-admin@nexora.test", passwordHash, roleId: adminRole.id },
      }),
      cleanupPrisma.user.upsert({
        where: { email: "pay-manager@nexora.test" },
        update: { passwordHash, isActive: true, roleId: managerRole.id },
        create: { fullName: "Pay Manager", email: "pay-manager@nexora.test", passwordHash, roleId: managerRole.id },
      }),
      cleanupPrisma.user.upsert({
        where: { email: "pay-sales@nexora.test" },
        update: { passwordHash, isActive: true, roleId: salesRole.id },
        create: { fullName: "Pay Sales", email: "pay-sales@nexora.test", passwordHash, roleId: salesRole.id },
      }),
      cleanupPrisma.user.upsert({
        where: { email: "pay-wh@nexora.test" },
        update: { passwordHash, isActive: true, roleId: warehouseRole.id },
        create: { fullName: "Pay Warehouse", email: "pay-wh@nexora.test", passwordHash, roleId: warehouseRole.id },
      }),
    ]);

    const login = async (email) => {
      const res = await request(app)
        .post("/api/auth/login")
        .send({ email, password: "PayTestPass#2026" });
      return res.body.data.accessToken;
    };

    [adminToken, managerToken, salesToken, warehouseToken] = await Promise.all([
      login(users[0].email),
      login(users[1].email),
      login(users[2].email),
      login(users[3].email),
    ]);

    category = await cleanupPrisma.category.upsert({
      where: { name: "Payment Test Category" },
      update: {},
      create: { name: "Payment Test Category" },
    });

    product = await cleanupPrisma.product.upsert({
      where: { sku: "PAY-SKU-001" },
      update: { name: "Payment Test Item", isActive: true, categoryId: category.id, unitPrice: 150 },
      create: {
        sku: "PAY-SKU-001",
        name: "Payment Test Item",
        categoryId: category.id,
        unit: "piece",
        unitPrice: 150,
        costPrice: 50,
        isActive: true,
      },
    });

    warehouse = await cleanupPrisma.warehouse.upsert({
      where: { name: "Payment Test Warehouse" },
      update: { isActive: true },
      create: { name: "Payment Test Warehouse", isActive: true },
    });

    customer = await cleanupPrisma.customer.create({
      data: { name: "Payment Customer Corp", isActive: true },
    });
    supplier = await cleanupPrisma.supplier.create({
      data: { name: "Payment Supplier Corp", isActive: true },
    });
  });

  afterAll(async () => {
    await cleanupPrisma.supplierPayment.deleteMany({ where: {} });
    await cleanupPrisma.supplierInvoiceItem.deleteMany({ where: {} });
    await cleanupPrisma.supplierInvoice.deleteMany({ where: {} });
    await cleanupPrisma.purchaseReceiptItem.deleteMany({ where: {} });
    await cleanupPrisma.purchaseReceipt.deleteMany({ where: {} });
    await cleanupPrisma.purchaseOrderItem.deleteMany({ where: {} });
    await cleanupPrisma.purchaseOrder.deleteMany({ where: {} });
    await cleanupPrisma.customerPayment.deleteMany({ where: {} });
    await cleanupPrisma.salesInvoiceItem.deleteMany({ where: {} });
    await cleanupPrisma.salesInvoice.deleteMany({ where: {} });
    await cleanupPrisma.stockMovement.deleteMany({ where: {} });
    await cleanupPrisma.stockReservation.deleteMany({ where: {} });
    await cleanupPrisma.salesOrderItem.deleteMany({ where: {} });
    await cleanupPrisma.salesOrder.deleteMany({ where: {} });
    if (customer?.id) await cleanupPrisma.customer.delete({ where: { id: customer.id } }).catch(() => {});
    if (supplier?.id) await cleanupPrisma.supplier.delete({ where: { id: supplier.id } }).catch(() => {});
  });

  it("supports partial & full customer payments, blocks voiding paid invoices, and supports reversal", async () => {
    const invoice = await createFulfilledSalesInvoice({ dueDate: "2020-02-01T00:00:00.000Z" });
    expect(Number(invoice.total)).toBe(300);

    // Sales can view payment history, but cannot record or reverse
    const salesView = await request(app)
      .get(`/api/sales/invoices/${invoice.id}/payments`)
      .set("Authorization", `Bearer ${salesToken}`);
    expect(salesView.status).toBe(200);
    expect(salesView.body.data.invoice.isOverdue).toBe(true);

    const salesRecord = await request(app)
      .post(`/api/sales/invoices/${invoice.id}/payments`)
      .set("Authorization", `Bearer ${salesToken}`)
      .send({ amount: "100.00", method: "CASH" });
    expect(salesRecord.status).toBe(403);

    // Warehouse blocked
    const whView = await request(app)
      .get(`/api/sales/invoices/${invoice.id}/payments`)
      .set("Authorization", `Bearer ${warehouseToken}`);
    expect(whView.status).toBe(403);

    // Zero or negative rejected
    const zeroRes = await request(app)
      .post(`/api/sales/invoices/${invoice.id}/payments`)
      .set("Authorization", `Bearer ${managerToken}`)
      .send({ amount: "0.00", method: "CASH" });
    expect(zeroRes.status).toBe(400);

    // Partial payment $100 -> PARTIALLY_PAID
    const idempKey = `cpay-1-${Date.now()}`;
    const p1 = await request(app)
      .post(`/api/sales/invoices/${invoice.id}/payments`)
      .set("Authorization", `Bearer ${managerToken}`)
      .set("X-Idempotency-Key", idempKey)
      .send({ amount: "100.00", method: "BANK_TRANSFER", reference: "WIRE-123" });
    expect(p1.status).toBe(201);
    expect(p1.body.data.payment.paymentNumber).toMatch(/^CPAY-\d{4}-\d{5}$/);
    expect(p1.body.data.invoice.status).toBe("PARTIALLY_PAID");
    expect(Number(p1.body.data.invoice.amountPaid)).toBe(100);

    // Idempotency replay returns same payment without double-counting
    const replay = await request(app)
      .post(`/api/sales/invoices/${invoice.id}/payments`)
      .set("Authorization", `Bearer ${managerToken}`)
      .set("X-Idempotency-Key", idempKey)
      .send({ amount: "100.00", method: "BANK_TRANSFER", reference: "WIRE-123" });
    expect(replay.status).toBe(201);
    expect(replay.body.data.payment.id).toBe(p1.body.data.payment.id);

    // Overpayment ($250 > $200 remaining) rejected with 422
    const overRes = await request(app)
      .post(`/api/sales/invoices/${invoice.id}/payments`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ amount: "250.00", method: "CASH" });
    expect(overRes.status).toBe(422);

    // Cannot void invoice with active payments (409)
    const voidBlocked = await request(app)
      .post(`/api/sales/invoices/${invoice.id}/void`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reason: "Try void" });
    expect(voidBlocked.status).toBe(409);

    // Remaining $200 -> PAID
    const p2 = await request(app)
      .post(`/api/sales/invoices/${invoice.id}/payments`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ amount: "200.00", method: "MOBILE_MONEY", reference: "MM-777" });
    expect(p2.status).toBe(201);
    expect(p2.body.data.invoice.status).toBe("PAID");
    expect(Number(p2.body.data.invoice.amountPaid)).toBe(300);

    // Reverse p2 -> reverts to PARTIALLY_PAID ($100)
    const rev = await request(app)
      .post(`/api/sales/payments/${p2.body.data.payment.id}/reverse`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reason: "Duplicate mobile money entry" });
    expect(rev.status).toBe(200);
    expect(rev.body.data.payment.status).toBe("REVERSED");
    expect(rev.body.data.invoice.status).toBe("PARTIALLY_PAID");
    expect(Number(rev.body.data.invoice.amountPaid)).toBe(100);
  });

  it("prevents concurrent overpayment on customer invoice", async () => {
    const invoice = await createFulfilledSalesInvoice();

    const [r1, r2] = await Promise.all([
      request(app)
        .post(`/api/sales/invoices/${invoice.id}/payments`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ amount: "200.00", method: "CASH" }),
      request(app)
        .post(`/api/sales/invoices/${invoice.id}/payments`)
        .set("Authorization", `Bearer ${managerToken}`)
        .send({ amount: "200.00", method: "CARD" }),
    ]);

    expect([r1.status, r2.status].sort()).toEqual([201, 422]);
  });

  it("enforces supplier invoice approval before payment, supports partial/full payment and reversal", async () => {
    // Discrepancy invoice: received 8, billed 10
    const sinv = await createSupplierInvoice({ receiveQty: "8", billQty: "10", billCost: "50.00" });
    expect(sinv.status).toBe("DISCREPANCY");

    // Blocked while DISCREPANCY
    const blockedRes = await request(app)
      .post(`/api/purchasing/invoices/${sinv.id}/payments`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ amount: "500.00", method: "CHEQUE" });
    expect(blockedRes.status).toBe(422);

    // Approve first
    await request(app)
      .post(`/api/purchasing/invoices/${sinv.id}/review`)
      .set("Authorization", `Bearer ${managerToken}`)
      .send({ decision: "APPROVED", reviewNotes: "Approved after supplier credit" });

    // Pay full $500
    const payRes = await request(app)
      .post(`/api/purchasing/invoices/${sinv.id}/payments`)
      .set("Authorization", `Bearer ${managerToken}`)
      .send({ amount: "500.00", method: "CHEQUE", reference: "CHQ-404" });
    expect(payRes.status).toBe(201);
    expect(payRes.body.data.payment.paymentNumber).toMatch(/^SPAY-\d{4}-\d{5}$/);
    expect(payRes.body.data.invoice.status).toBe("PAID");

    // Reverse -> restores APPROVED
    const revRes = await request(app)
      .post(`/api/purchasing/payments/${payRes.body.data.payment.id}/reverse`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reason: "Cheque cancelled" });
    expect(revRes.status).toBe(200);
    expect(revRes.body.data.invoice.status).toBe("APPROVED");
    expect(Number(revRes.body.data.invoice.amountPaid)).toBe(0);
  });
});
