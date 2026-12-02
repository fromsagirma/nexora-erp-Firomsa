import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { supplierSchema } from "../src/features/suppliers/schemas/supplier.schema.js";
import { suppliersDemo } from "../src/features/suppliers/suppliers.demo.js";
import {
  calculateOrderTotals,
  purchaseOrderSchema,
} from "../src/features/purchasing/schemas/purchase-order.schema.js";
import {
  receivingSchema,
  validateReceivingQuantities,
} from "../src/features/purchasing/schemas/receiving.schema.js";
import { purchasingDemo } from "../src/features/purchasing/purchasing.demo.js";

const SUPPLIER_ID = "66666666-6666-4666-8666-666666666601";
const PROD_1 = "11111111-1111-4111-8111-111111111101";
const PROD_2 = "11111111-1111-4111-8111-111111111102";
const WH_1 = "22222222-2222-4222-8222-222222222201";
const PO_ITEM_1 = "88888888-8888-4888-8888-888888888801";

describe("Suppliers Validation, Demo & Missing API", () => {
  it("validates supplier schema", () => {
    assert.equal(
      supplierSchema.safeParse({ name: "Vendor A", email: "a@b.com" }).success,
      true
    );
    assert.equal(
      supplierSchema.safeParse({ name: "", email: "bad-email" }).success,
      false
    );
  });

  it("filters simulated suppliers by search and active status", async () => {
    const activeOnly = await suppliersDemo.listSuppliers({ isActive: "true" });
    assert.equal(activeOnly.data.items.every((s) => s.isActive), true);
  });
});

describe("Purchase Order Validation & Calculations", () => {
  it("rejects duplicate product lines in one purchase order", () => {
    const res = purchaseOrderSchema.safeParse({
      supplierId: SUPPLIER_ID,
      items: [
        { productId: PROD_1, quantityOrdered: "5", unitCost: "10.00" },
        { productId: PROD_1, quantityOrdered: "2", unitCost: "10.00" },
      ],
    });
    assert.equal(res.success, false);
  });

  it("calculates order quantity and USD totals accurately", () => {
    const totals = calculateOrderTotals([
      { productId: PROD_1, quantityOrdered: "2.500", unitCost: "10.00" },
      { productId: PROD_2, quantityOrdered: "3.000", unitCost: "15.50" },
    ]);
    assert.equal(totals.totalQuantity, "5.500");
    assert.equal(totals.totalAmount, "71.50");
  });
});

describe("Goods Receiving Validation & Partial Receiving", () => {
  it("requires at least one positive received quantity", () => {
    const res = receivingSchema.safeParse({
      purchaseOrderId: SUPPLIER_ID,
      warehouseId: WH_1,
      items: [{ purchaseOrderItemId: PO_ITEM_1, quantityReceived: "0" }],
    });
    assert.equal(res.success, false);
  });

  it("rejects received quantity exceeding remaining order balance", () => {
    const errors = validateReceivingQuantities(
      [{ purchaseOrderItemId: PO_ITEM_1, quantityReceived: "7.000" }],
      [{ id: PO_ITEM_1, quantityOrdered: "10.000", quantityReceived: "4.000" }]
    );
    assert.ok(errors && errors[0]);
    assert.match(errors[0], /Exceeds remaining quantity/i);

    const valid = validateReceivingQuantities(
      [{ purchaseOrderItemId: PO_ITEM_1, quantityReceived: "6.000" }],
      [{ id: PO_ITEM_1, quantityOrdered: "10.000", quantityReceived: "4.000" }]
    );
    assert.equal(valid, null);
  });

  it("simulates partial receiving in demo mode and marks record simulated", async () => {
    const res = await purchasingDemo.createReceipt({
      purchaseOrderId: "77777777-7777-4777-8777-777777777702",
      warehouseId: WH_1,
      notes: "Partial test receipt",
      items: [
        {
          purchaseOrderItemId: "88888888-8888-4888-8888-888888888803",
          quantityReceived: "10.000",
        },
      ],
    });
    assert.equal(res.success, true);
    assert.equal(res.data.receipt.isSimulated, true);
    assert.equal(res.data.order.status, "PARTIALLY_RECEIVED");
  });
});
