import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";
import request from "supertest";
import { cleanupPrisma } from "./setup.js";
import { hashPassword } from "../src/utils/password.js";
import app from "../src/app.js";

describe("Phase 2 — Supplier Invoice Recording & 3-Way Matching", () => {
  let adminToken;
  let managerToken;
  let salesToken;
  let warehouseToken;

  let supplierA;
  let supplierB;
  let product;
  let warehouse;
  let category;

  async function createPoAndReceive({
    supplierId = supplierA.id,
    status = "ORDERED",
    orderedQty = "20",
    unitCost = "50.00",
    receiveBatches = [],
  } = {}) {
    const poRes = await request(app)
      .post("/api/purchasing/orders")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        supplierId,
        status,
        items: [{ productId: product.id, quantityOrdered: orderedQty, unitCost }],
      });
    const po = poRes.body.data;
    const poItem = po.items[0];

    for (let i = 0; i < receiveBatches.length; i += 1) {
      await request(app)
        .post("/api/purchasing/receipts")
        .set("Authorization", `Bearer ${warehouseToken}`)
        .set("X-Idempotency-Key", `rcpt-${po.id}-${i}-${Date.now()}`)
        .send({
          purchaseOrderId: po.id,
          warehouseId: warehouse.id,
          items: [{ purchaseOrderItemId: poItem.id, quantityReceived: receiveBatches[i] }],
        });
    }

    return { po, poItem };
  }

  beforeAll(async () => {
    const [adminRole, managerRole, salesRole, warehouseRole] = await Promise.all([
      cleanupPrisma.role.findUnique({ where: { name: "Admin" } }),
      cleanupPrisma.role.findUnique({ where: { name: "Manager" } }),
      cleanupPrisma.role.findUnique({ where: { name: "Sales" } }),
      cleanupPrisma.role.findUnique({ where: { name: "Warehouse" } }),
    ]);

    const passwordHash = await hashPassword("SupInvTestPass#2026");

    const users = await Promise.all([
      cleanupPrisma.user.upsert({
        where: { email: "sinv-admin@nexora.test" },
        update: { passwordHash, isActive: true, roleId: adminRole.id },
        create: { fullName: "SInv Admin", email: "sinv-admin@nexora.test", passwordHash, roleId: adminRole.id },
      }),
      cleanupPrisma.user.upsert({
        where: { email: "sinv-manager@nexora.test" },
        update: { passwordHash, isActive: true, roleId: managerRole.id },
        create: { fullName: "SInv Manager", email: "sinv-manager@nexora.test", passwordHash, roleId: managerRole.id },
      }),
      cleanupPrisma.user.upsert({
        where: { email: "sinv-sales@nexora.test" },
        update: { passwordHash, isActive: true, roleId: salesRole.id },
        create: { fullName: "SInv Sales", email: "sinv-sales@nexora.test", passwordHash, roleId: salesRole.id },
      }),
      cleanupPrisma.user.upsert({
        where: { email: "sinv-wh@nexora.test" },
        update: { passwordHash, isActive: true, roleId: warehouseRole.id },
        create: { fullName: "SInv Warehouse", email: "sinv-wh@nexora.test", passwordHash, roleId: warehouseRole.id },
      }),
    ]);

    const login = async (email) => {
      const res = await request(app)
        .post("/api/auth/login")
        .send({ email, password: "SupInvTestPass#2026" });
      return res.body.data.accessToken;
    };

    [adminToken, managerToken, salesToken, warehouseToken] = await Promise.all([
      login(users[0].email),
      login(users[1].email),
      login(users[2].email),
      login(users[3].email),
    ]);

    category = await cleanupPrisma.category.upsert({
      where: { name: "Supplier Invoice Test Category" },
      update: {},
      create: { name: "Supplier Invoice Test Category" },
    });

    product = await cleanupPrisma.product.upsert({
      where: { sku: "SINV-SKU-001" },
      update: { name: "Barcode Terminal", isActive: true, categoryId: category.id, costPrice: 50 },
      create: {
        sku: "SINV-SKU-001",
        name: "Barcode Terminal",
        categoryId: category.id,
        unit: "piece",
        unitPrice: 90,
        costPrice: 50,
        isActive: true,
      },
    });

    warehouse = await cleanupPrisma.warehouse.upsert({
      where: { name: "Supplier Invoice Test Warehouse" },
      update: { isActive: true },
      create: { name: "Supplier Invoice Test Warehouse", isActive: true },
    });

    supplierA = await cleanupPrisma.supplier.create({
      data: { name: "Supplier Alpha Test", email: "alpha@sinv.test", isActive: true },
    });
    supplierB = await cleanupPrisma.supplier.create({
      data: { name: "Supplier Beta Test", email: "beta@sinv.test", isActive: true },
    });
  });

  afterAll(async () => {
    await cleanupPrisma.supplierInvoiceItem.deleteMany({ where: {} });
    await cleanupPrisma.supplierInvoice.deleteMany({ where: {} });
    await cleanupPrisma.stockMovement.deleteMany({ where: {} });
    await cleanupPrisma.purchaseReceiptItem.deleteMany({ where: {} });
    await cleanupPrisma.purchaseReceipt.deleteMany({ where: {} });
    await cleanupPrisma.purchaseOrderItem.deleteMany({ where: {} });
    await cleanupPrisma.purchaseOrder.deleteMany({ where: {} });
    if (supplierA?.id) await cleanupPrisma.supplier.delete({ where: { id: supplierA.id } }).catch(() => {});
    if (supplierB?.id) await cleanupPrisma.supplier.delete({ where: { id: supplierB.id } }).catch(() => {});
  });

  it("enforces RBAC: blocks Sales and Warehouse from Supplier Invoices", async () => {
    const salesRes = await request(app)
      .get("/api/purchasing/invoices")
      .set("Authorization", `Bearer ${salesToken}`);
    expect(salesRes.status).toBe(403);

    const whRes = await request(app)
      .get("/api/purchasing/invoices")
      .set("Authorization", `Bearer ${warehouseToken}`);
    expect(whRes.status).toBe(403);
  });

  it("records MATCHED invoice across multiple receipts without altering stock balances", async () => {
    const { po, poItem } = await createPoAndReceive({
      orderedQty: "20",
      unitCost: "50.00",
      receiveBatches: ["8", "12"],
    });

    const balBefore = await cleanupPrisma.stockBalance.findUnique({
      where: { productId_warehouseId: { productId: product.id, warehouseId: warehouse.id } },
    });

    const res = await request(app)
      .post("/api/purchasing/invoices")
      .set("Authorization", `Bearer ${managerToken}`)
      .set("X-Idempotency-Key", `sinv-match-${Date.now()}`)
      .send({
        supplierId: supplierA.id,
        purchaseOrderId: po.id,
        supplierInvoiceNumber: "SUP-BILL-1001",
        items: [{ purchaseOrderItemId: poItem.id, quantityInvoiced: "20", unitCost: "50.00" }],
      });

    expect(res.status).toBe(201);
    expect(res.body.data.internalNumber).toMatch(/^SINV-\d{4}-\d{5}$/);
    expect(res.body.data.status).toBe("MATCHED");
    expect(res.body.data.matchStatus).toBe("MATCHED");
    expect(Number(res.body.data.total)).toBe(1000);
    expect(res.body.data.items[0].receivedQtySnapshot).toBe("20");

    // StockBalance must remain unchanged
    const balAfter = await cleanupPrisma.stockBalance.findUnique({
      where: { productId_warehouseId: { productId: product.id, warehouseId: warehouse.id } },
    });
    expect(balAfter.onHand.toString()).toBe(balBefore.onHand.toString());
  });

  it("flags QUANTITY_MISMATCH, PRICE_MISMATCH, and cumulative partial-invoice overbilling, and supports review/void", async () => {
    const { po, poItem } = await createPoAndReceive({
      orderedQty: "20",
      unitCost: "50.00",
      receiveBatches: ["18"],
    });

    // Billed 20 when only 18 received, and at $55 instead of $50
    const res = await request(app)
      .post("/api/purchasing/invoices")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        supplierId: supplierA.id,
        purchaseOrderId: po.id,
        supplierInvoiceNumber: "SUP-BILL-DISC-1",
        items: [{ purchaseOrderItemId: poItem.id, quantityInvoiced: "20", unitCost: "55.00" }],
      });

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe("DISCREPANCY");
    expect(res.body.data.matchStatus).toBe("QUANTITY_AND_PRICE_MISMATCH");

    // Duplicate invoice number for same supplier -> 409
    const dupRes = await request(app)
      .post("/api/purchasing/invoices")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        supplierId: supplierA.id,
        purchaseOrderId: po.id,
        supplierInvoiceNumber: "SUP-BILL-DISC-1",
        items: [{ purchaseOrderItemId: poItem.id, quantityInvoiced: "1", unitCost: "50.00" }],
      });
    expect(dupRes.status).toBe(409);

    // Manager disputes, then Admin voids, allowing re-recording same supplierInvoiceNumber
    const disputeRes = await request(app)
      .post(`/api/purchasing/invoices/${res.body.data.id}/review`)
      .set("Authorization", `Bearer ${managerToken}`)
      .send({ decision: "DISPUTED", reviewNotes: "Billed 20 but only 18 received" });
    expect(disputeRes.status).toBe(200);
    expect(disputeRes.body.data.status).toBe("DISPUTED");

    const voidRes = await request(app)
      .post(`/api/purchasing/invoices/${res.body.data.id}/void`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reason: "Supplier issued corrected bill" });
    expect(voidRes.status).toBe(200);
    expect(voidRes.body.data.status).toBe("VOID");

    // Partial invoice #1 (10 units @ $50) -> MATCHED
    const part1 = await request(app)
      .post("/api/purchasing/invoices")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        supplierId: supplierA.id,
        purchaseOrderId: po.id,
        supplierInvoiceNumber: "SUP-BILL-DISC-1",
        items: [{ purchaseOrderItemId: poItem.id, quantityInvoiced: "10", unitCost: "50.00" }],
      });
    expect(part1.status).toBe(201);
    expect(part1.body.data.status).toBe("MATCHED");

    // Partial invoice #2 (10 more units -> cumulative 20 > 18 received) -> QUANTITY_MISMATCH
    const part2 = await request(app)
      .post("/api/purchasing/invoices")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        supplierId: supplierA.id,
        purchaseOrderId: po.id,
        supplierInvoiceNumber: "SUP-BILL-DISC-2",
        items: [{ purchaseOrderItemId: poItem.id, quantityInvoiced: "10", unitCost: "50.00" }],
      });
    expect(part2.status).toBe(201);
    expect(part2.body.data.status).toBe("DISCREPANCY");
    expect(part2.body.data.matchStatus).toBe("QUANTITY_MISMATCH");
    expect(part2.body.data.items[0].previouslyInvoicedSnapshot).toBe("10");
  });

  it("rejects supplier/PO mismatch, DRAFT PO, and allows same invoice number across different suppliers", async () => {
    const { po: poA, poItem: poItemA } = await createPoAndReceive({
      supplierId: supplierA.id,
      orderedQty: "5",
      unitCost: "50.00",
      receiveBatches: ["5"],
    });
    const { po: draftPo, poItem: draftItem } = await createPoAndReceive({
      supplierId: supplierA.id,
      status: "DRAFT",
      orderedQty: "5",
      unitCost: "50.00",
    });
    const { po: poB, poItem: poItemB } = await createPoAndReceive({
      supplierId: supplierB.id,
      orderedQty: "5",
      unitCost: "50.00",
      receiveBatches: ["5"],
    });

    // Supplier mismatch
    const mismatchRes = await request(app)
      .post("/api/purchasing/invoices")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        supplierId: supplierB.id,
        purchaseOrderId: poA.id,
        supplierInvoiceNumber: "SHARED-001",
        items: [{ purchaseOrderItemId: poItemA.id, quantityInvoiced: "5", unitCost: "50.00" }],
      });
    expect(mismatchRes.status).toBe(422);

    // DRAFT PO rejected
    const draftRes = await request(app)
      .post("/api/purchasing/invoices")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        supplierId: supplierA.id,
        purchaseOrderId: draftPo.id,
        supplierInvoiceNumber: "DRAFT-001",
        items: [{ purchaseOrderItemId: draftItem.id, quantityInvoiced: "5", unitCost: "50.00" }],
      });
    expect(draftRes.status).toBe(422);

    // Same supplierInvoiceNumber allowed across different suppliers
    const rA = await request(app)
      .post("/api/purchasing/invoices")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        supplierId: supplierA.id,
        purchaseOrderId: poA.id,
        supplierInvoiceNumber: "SHARED-INV-99",
        items: [{ purchaseOrderItemId: poItemA.id, quantityInvoiced: "5", unitCost: "50.00" }],
      });
    const rB = await request(app)
      .post("/api/purchasing/invoices")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        supplierId: supplierB.id,
        purchaseOrderId: poB.id,
        supplierInvoiceNumber: "SHARED-INV-99",
        items: [{ purchaseOrderItemId: poItemB.id, quantityInvoiced: "5", unitCost: "50.00" }],
      });
    expect(rA.status).toBe(201);
    expect(rB.status).toBe(201);
  });
});
