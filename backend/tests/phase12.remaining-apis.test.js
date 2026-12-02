import { describe, it, expect, beforeAll } from "@jest/globals";
import { cleanupPrisma } from "./setup.js";
import { createPartnerService } from "../src/services/partner.service.js";
import {
  createPurchaseOrder,
  createPurchaseReceipt,
  listPurchaseOrders,
} from "../src/services/purchasing.service.js";
import {
  cancelSalesOrder,
  confirmSalesOrder,
  createSalesOrder,
  fulfillSalesOrder,
  updateSalesOrder,
} from "../src/services/sales.service.js";
import { listAuditLogs } from "../src/services/audit.service.js";
import { exportSalesCsv, exportStockCsv } from "../src/services/report.service.js";

const supplierService = createPartnerService("supplier", "Supplier");
const customerService = createPartnerService("customer", "Customer");

describe("Remaining Backend APIs — Suppliers, Customers, Purchasing, Sales, Audit & Reports", () => {
  let actor;
  let product;
  let warehouse;

  beforeAll(async () => {
    const adminRole = await cleanupPrisma.role.findUnique({ where: { name: "Admin" } });
    actor = await cleanupPrisma.user.upsert({
      where: { email: "test@example.com" },
      update: {},
      create: {
        fullName: "Test Admin",
        email: "test@example.com",
        passwordHash: "hashed-test",
        roleId: adminRole.id,
      },
    });

    const category = await cleanupPrisma.category.upsert({
      where: { name: "Test Category" },
      update: {},
      create: { name: "Test Category" },
    });

    product = await cleanupPrisma.product.upsert({
      where: { sku: "TEST-SKU-001" },
      update: { name: "Test Product", categoryId: category.id, isActive: true },
      create: {
        sku: "TEST-SKU-001",
        name: "Test Product",
        categoryId: category.id,
        unit: "piece",
        unitPrice: 50,
        costPrice: 25,
        isActive: true,
      },
    });

    warehouse = await cleanupPrisma.warehouse.upsert({
      where: { name: "Warehouse A" },
      update: { isActive: true },
      create: { name: "Warehouse A", isActive: true },
    });
  });

  it("supports Supplier & Customer CRUD, duplicate prevention, and audit logging", async () => {
    const sup = await supplierService.create(
      { name: "Test Supplier Alpha", email: "alpha@sup.test" },
      actor.id
    );
    expect(sup.name).toBe("Test Supplier Alpha");

    await expect(
      supplierService.create({ name: "test supplier alpha" }, actor.id)
    ).rejects.toMatchObject({ status: 409 });

    const cust = await customerService.create(
      { name: "Test Customer Beta", email: "beta@cust.test" },
      actor.id
    );
    expect(cust.name).toBe("Test Customer Beta");

    const updatedCust = await customerService.update(
      cust.id,
      { name: "Test Customer Beta Updated", isActive: true },
      actor.id
    );
    expect(updatedCust.name).toBe("Test Customer Beta Updated");

    const logs = await listAuditLogs({ entityType: "Customer" });
    expect(logs.total).toBeGreaterThanOrEqual(2);
  });

  it("enforces Purchasing partial/full receiving, over-receiving rejection, and idempotent replay", async () => {
    const sup = await supplierService.create(
      { name: `Test Supplier PO ${Date.now()}` },
      actor.id
    );

    const po = await createPurchaseOrder(
      {
        supplierId: sup.id,
        status: "ORDERED",
        items: [{ productId: product.id, quantityOrdered: "10.000", unitCost: "20.00" }],
      },
      actor.id
    );
    expect(po.total.toString()).toBe("200");

    const poItem = po.items[0];

    // Partial receive 4
    const r1 = await createPurchaseReceipt({
      purchaseOrderId: po.id,
      warehouseId: warehouse.id,
      items: [{ purchaseOrderItemId: poItem.id, quantityReceived: "4.000" }],
      actorId: actor.id,
      idempotencyKey: `po-rcpt-1-${po.id}`,
    });
    expect(r1.order.status).toBe("PARTIALLY_RECEIVED");

    // Idempotent replay with same key returns same receipt without double-counting
    const r1Replay = await createPurchaseReceipt({
      purchaseOrderId: po.id,
      warehouseId: warehouse.id,
      items: [{ purchaseOrderItemId: poItem.id, quantityReceived: "4.000" }],
      actorId: actor.id,
      idempotencyKey: `po-rcpt-1-${po.id}`,
    });
    expect(r1Replay.receipt.id).toBe(r1.receipt.id);

    // Over-receiving 7 when remaining is 6 must fail with 400
    await expect(
      createPurchaseReceipt({
        purchaseOrderId: po.id,
        warehouseId: warehouse.id,
        items: [{ purchaseOrderItemId: poItem.id, quantityReceived: "7.000" }],
        actorId: actor.id,
      })
    ).rejects.toMatchObject({ status: 400 });

    // Receive remaining 6 -> FULLY_RECEIVED
    const r2 = await createPurchaseReceipt({
      purchaseOrderId: po.id,
      warehouseId: warehouse.id,
      items: [{ purchaseOrderItemId: poItem.id, quantityReceived: "6.000" }],
      actorId: actor.id,
    });
    expect(r2.order.status).toBe("FULLY_RECEIVED");

    const listed = await listPurchaseOrders({ supplierId: sup.id });
    expect(listed.total).toBe(1);
  });

  it("enforces Sales Order stock reservation, cancellation release, and atomic fulfillment", async () => {
    const sup = await supplierService.create(
      { name: `Test Supplier Stock ${Date.now()}` },
      actor.id
    );
    const po = await createPurchaseOrder(
      {
        supplierId: sup.id,
        status: "ORDERED",
        items: [{ productId: product.id, quantityOrdered: "10.000", unitCost: "15.00" }],
      },
      actor.id
    );
    await createPurchaseReceipt({
      purchaseOrderId: po.id,
      warehouseId: warehouse.id,
      items: [{ purchaseOrderItemId: po.items[0].id, quantityReceived: "10.000" }],
      actorId: actor.id,
    });

    const cust = await customerService.create(
      { name: `Test Customer Sales ${Date.now()}` },
      actor.id
    );

    // Create draft exceeding stock (15 > 10) -> confirm must reject with 409
    const draft = await createSalesOrder(
      {
        customerId: cust.id,
        items: [
          {
            productId: product.id,
            warehouseId: warehouse.id,
            quantity: "15.000",
            unitPrice: "50.00",
          },
        ],
      },
      actor.id
    );
    await expect(confirmSalesOrder(draft.id, actor.id)).rejects.toMatchObject({
      status: 409,
    });

    // Update draft to 4 -> confirm (ACTIVE) -> cancel (RELEASED)
    await updateSalesOrder(
      draft.id,
      {
        customerId: cust.id,
        items: [
          {
            productId: product.id,
            warehouseId: warehouse.id,
            quantity: "4.000",
            unitPrice: "50.00",
          },
        ],
      },
      actor.id
    );
    const confirmedForCancel = await confirmSalesOrder(draft.id, actor.id);
    expect(confirmedForCancel.status).toBe("CONFIRMED");
    expect(confirmedForCancel.items[0].reservation.status).toBe("ACTIVE");

    const cancelled = await cancelSalesOrder(draft.id, actor.id);
    expect(cancelled.status).toBe("CANCELLED");
    expect(cancelled.items[0].reservation.status).toBe("RELEASED");

    // New draft -> confirm -> atomic fulfill -> duplicate fulfill rejected
    const order2 = await createSalesOrder(
      {
        customerId: cust.id,
        items: [
          {
            productId: product.id,
            warehouseId: warehouse.id,
            quantity: "6.000",
            unitPrice: "50.00",
          },
        ],
      },
      actor.id
    );
    await confirmSalesOrder(order2.id, actor.id);
    const fulfilled = await fulfillSalesOrder(order2.id, actor.id);
    expect(fulfilled.status).toBe("FULFILLED");
    expect(fulfilled.items[0].reservation.status).toBe("CONSUMED");

    await expect(fulfillSalesOrder(order2.id, actor.id)).rejects.toMatchObject({
      status: 409,
    });

    const salesCsv = await exportSalesCsv({ status: "FULFILLED" });
    expect(salesCsv).toContain("Order ID");
    expect(salesCsv).toContain("FULFILLED");

    const stockCsv = await exportStockCsv({ warehouseId: warehouse.id });
    expect(stockCsv).toContain("TEST-SKU-001");
  });
});
