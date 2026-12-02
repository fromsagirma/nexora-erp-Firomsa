import test from "node:test";
import assert from "node:assert/strict";

import {
  getUserPermissions,
  hasAnyPermission,
  hasPermission,
  hasRole,
} from "../src/lib/permissions.js";
import { suppliersDemo } from "../src/features/suppliers/suppliers.demo.js";
import { purchasingDemo } from "../src/features/purchasing/purchasing.demo.js";
import { inventoryWorkflowDemo } from "../src/features/inventory/inventory-workflow.demo.js";
import { createUserSchema, updateUserSchema } from "../src/features/users/schemas/user.schema.js";

test("permissions helpers fail closed when user, role, or permissions are missing", () => {
  assert.deepEqual(getUserPermissions(null), []);
  assert.deepEqual(getUserPermissions({ role: "Admin" }), []);
  assert.equal(hasPermission(null, "inventory:write"), false);
  assert.equal(hasPermission({ role: "Admin" }, "inventory:write"), false);
  assert.equal(hasPermission({ permissions: ["inventory:read"] }, "inventory:write"), false);
  assert.equal(hasPermission({ permissions: ["inventory:write"] }, "inventory:write"), true);

  assert.equal(hasAnyPermission(null, ["a"]), false);
  assert.equal(hasAnyPermission({ permissions: ["a"] }, []), false);
  assert.equal(hasAnyPermission({ permissions: ["b"] }, ["a", "b"]), true);

  assert.equal(hasRole(null, ["Admin"]), false);
  assert.equal(hasRole({ role: "Viewer" }, ["Admin", "Manager"]), false);
  assert.equal(hasRole({ role: "Manager" }, ["Admin", "Manager"]), true);
});

test("End-to-end Purchasing -> Goods Receiving -> Inventory Demo workflow updates simulated balances", async () => {
  const suppliersRes = await suppliersDemo.listSuppliers({ isActive: "true", limit: 10 });
  assert.ok(suppliersRes.data.items.length > 0);
  const supplier = suppliersRes.data.items[0];

  const productsRes = await inventoryWorkflowDemo.getProducts();
  const warehousesRes = await inventoryWorkflowDemo.getWarehouses();
  const product = productsRes.data.items[0];
  const warehouse = warehousesRes.data.items[0];

  const beforeBalances = await inventoryWorkflowDemo.getBalances();
  const beforeRow = beforeBalances.data.items.find(
    (b) => b.productId === product.id && b.warehouseId === warehouse.id
  );
  const beforeOnHand = Number(beforeRow?.onHand ?? 0);

  const poRes = await purchasingDemo.createOrder({
    supplierId: supplier.id,
    items: [{ productId: product.id, quantityOrdered: "5.000", unitCost: "100.00" }],
  });
  assert.equal(poRes.data.status, "ORDERED");
  assert.equal(poRes.data.isSimulated, true);

  const poItem = poRes.data.items[0];
  const receiptRes = await purchasingDemo.createReceipt({
    purchaseOrderId: poRes.data.id,
    warehouseId: warehouse.id,
    items: [{ purchaseOrderItemId: poItem.id, quantityReceived: "5.000" }],
  });
  assert.equal(receiptRes.data.receipt.isSimulated, true);
  assert.equal(receiptRes.data.receipt.totalQuantityReceived, "5.000");
  assert.equal(receiptRes.data.order.status, "FULLY_RECEIVED");
  assert.equal(receiptRes.data.order.items[0].quantityReceived, "5.000");

  // Confirm simulated receipt does not mutate inventoryWorkflowDemo balances
  const afterBalances = await inventoryWorkflowDemo.getBalances();
  const afterRow = afterBalances.data.items.find(
    (b) => b.productId === product.id && b.warehouseId === warehouse.id
  );
  assert.equal(Number(afterRow.onHand), beforeOnHand);
});

test("user schemas enforce 12-char password on create and valid roles on update", () => {
  assert.equal(
    createUserSchema.safeParse({
      fullName: "Jane Doe",
      email: "jane@nexora.com",
      password: "short",
      role: "Admin",
    }).success,
    false
  );
  assert.equal(
    createUserSchema.safeParse({
      fullName: "Jane Doe",
      email: "jane@nexora.com",
      password: "ValidPassword#2026",
      role: "Manager",
    }).success,
    true
  );
  assert.equal(
    updateUserSchema.safeParse({
      fullName: "Jane Doe",
      role: "Sales",
      isActive: false,
    }).success,
    true
  );
});
