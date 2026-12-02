import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  adjustmentSchema,
  validateAdjustmentBalance,
} from "../src/features/inventory/schemas/adjustment.schema.js";
import {
  transferSchema,
  validateTransferBalance,
} from "../src/features/inventory/schemas/transfer.schema.js";
import { inventoryWorkflowDemo } from "../src/features/inventory/inventory-workflow.demo.js";

const VALID_PRODUCT_ID = "11111111-1111-4111-8111-111111111101";
const VALID_WH_A = "22222222-2222-4222-8222-222222222201";
const VALID_WH_B = "22222222-2222-4222-8222-222222222202";

describe("Inventory Adjustment Validation", () => {
  it("accepts valid adjustment payload with up to 3 decimals", () => {
    const res = adjustmentSchema.safeParse({
      productId: VALID_PRODUCT_ID,
      warehouseId: VALID_WH_A,
      type: "ADJUSTMENT_IN",
      quantity: "12.345",
      notes: "Cycle count reconciliation",
    });
    assert.equal(res.success, true);
  });

  it("rejects zero, negative, or >3 decimal places", () => {
    for (const qty of ["0", "-5", "1.2345", "abc"]) {
      const res = adjustmentSchema.safeParse({
        productId: VALID_PRODUCT_ID,
        warehouseId: VALID_WH_A,
        type: "ADJUSTMENT_OUT",
        quantity: qty,
        notes: "Test",
      });
      assert.equal(res.success, false);
    }
  });

  it("prevents ADJUSTMENT_OUT from exceeding available stock", () => {
    const err = validateAdjustmentBalance("ADJUSTMENT_OUT", "7.000", "6.000");
    assert.match(err, /exceeds available stock/i);
    assert.equal(validateAdjustmentBalance("ADJUSTMENT_OUT", "6.000", "6.000"), null);
    assert.equal(validateAdjustmentBalance("ADJUSTMENT_IN", "999.000", "0.000"), null);
  });
});

describe("Inventory Transfer Validation", () => {
  it("rejects identical source and destination warehouses", () => {
    const res = transferSchema.safeParse({
      productId: VALID_PRODUCT_ID,
      fromWarehouseId: VALID_WH_A,
      toWarehouseId: VALID_WH_A,
      quantity: "5",
      notes: "",
    });
    assert.equal(res.success, false);
    assert.equal(
      res.error.issues[0].message,
      "Source and destination warehouses must be different."
    );
  });

  it("prevents transfer quantity from exceeding source available stock", () => {
    const err = validateTransferBalance("10.500", "10.000");
    assert.match(err, /exceeds source available stock/i);
    assert.equal(validateTransferBalance("10.000", "10.000"), null);
  });
});

describe("Inventory Workflow Demo Fixtures", () => {
  it("simulates adjustment and marks record as simulated", async () => {
    const res = await inventoryWorkflowDemo.createAdjustment({
      productId: VALID_PRODUCT_ID,
      warehouseId: VALID_WH_A,
      type: "ADJUSTMENT_IN",
      quantity: "2.000",
      notes: "Unit test simulation",
    });
    assert.equal(res.success, true);
    assert.equal(res.data.movement.isSimulated, true);
  });

  it("rejects simulated transfer exceeding source available stock", async () => {
    await assert.rejects(
      () =>
        inventoryWorkflowDemo.createTransfer({
          productId: VALID_PRODUCT_ID,
          fromWarehouseId: VALID_WH_A,
          toWarehouseId: VALID_WH_B,
          quantity: "99999",
          notes: "Too large",
        }),
      (err) => err?.status === 400
    );
  });
});
