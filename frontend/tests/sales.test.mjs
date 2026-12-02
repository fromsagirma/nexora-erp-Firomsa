import test from "node:test";
import assert from "node:assert/strict";

import { customerSchema } from "../src/features/customers/schemas/customer.schema.js";
import {
  calculateSalesOrderTotals,
  formatUsd,
  salesOrderSchema,
} from "../src/features/sales/schemas/sales-order.schema.js";
import { customersDemo } from "../src/features/customers/customers.demo.js";
import { salesDemo } from "../src/features/sales/sales.demo.js";

const ACTIVE_CUSTOMER_ID = "77777777-7777-4777-8777-777777777701";
const INACTIVE_CUSTOMER_ID = "77777777-7777-4777-8777-777777777704";
const PRODUCT_1_ID = "11111111-1111-4111-8111-111111111101";
const PRODUCT_2_ID = "11111111-1111-4111-8111-111111111102";
const WAREHOUSE_1_ID = "22222222-2222-4222-8222-222222222201";

test("customerSchema validates valid customer and rejects invalid inputs", () => {
  const valid = customerSchema.safeParse({
    name: "Acme Wholesale",
    email: "billing@acme.example",
    phone: "+1-555-0199",
    address: "100 Main St",
    isActive: true,
  });
  assert.equal(valid.success, true);

  const missingName = customerSchema.safeParse({ name: "   ", email: "" });
  assert.equal(missingName.success, false);

  const badEmail = customerSchema.safeParse({ name: "Acme", email: "not-an-email" });
  assert.equal(badEmail.success, false);
});

test("salesOrderSchema enforces valid lines and unique product+warehouse per order", () => {
  const valid = salesOrderSchema.safeParse({
    customerId: ACTIVE_CUSTOMER_ID,
    items: [
      {
        productId: PRODUCT_1_ID,
        warehouseId: WAREHOUSE_1_ID,
        quantity: "2.500",
        unitPrice: "150.00",
      },
      {
        productId: PRODUCT_2_ID,
        warehouseId: WAREHOUSE_1_ID,
        quantity: "5",
        unitPrice: "20.00",
      },
    ],
  });
  assert.equal(valid.success, true);

  const duplicateLine = salesOrderSchema.safeParse({
    customerId: ACTIVE_CUSTOMER_ID,
    items: [
      {
        productId: PRODUCT_1_ID,
        warehouseId: WAREHOUSE_1_ID,
        quantity: "1",
        unitPrice: "10.00",
      },
      {
        productId: PRODUCT_1_ID,
        warehouseId: WAREHOUSE_1_ID,
        quantity: "2",
        unitPrice: "10.00",
      },
    ],
  });
  assert.equal(duplicateLine.success, false);

  const zeroQty = salesOrderSchema.safeParse({
    customerId: ACTIVE_CUSTOMER_ID,
    items: [
      {
        productId: PRODUCT_1_ID,
        warehouseId: WAREHOUSE_1_ID,
        quantity: "0",
        unitPrice: "10.00",
      },
    ],
  });
  assert.equal(zeroQty.success, false);
});

test("calculateSalesOrderTotals and formatUsd compute accurate USD totals", () => {
  const totals = calculateSalesOrderTotals([
    { quantity: "2.5", unitPrice: "100.00" },
    { quantity: "3", unitPrice: "25.50" },
  ]);
  assert.equal(totals.totalQuantity, "5.500");
  assert.equal(totals.totalAmount, "326.50");
  assert.equal(formatUsd(totals.totalAmount), "$326.50");
});

test("customersDemo supports create, search, duplicate check, and update", async () => {
  const created = await customersDemo.createCustomer({
    name: "Summit Distribution Test",
    email: "ops@summit.example",
    phone: "+1-555-0300",
    address: "500 Peak Ave",
  });
  assert.equal(created.data.name, "Summit Distribution Test");
  assert.equal(created.data.isActive, true);

  await assert.rejects(
    () => customersDemo.createCustomer({ name: "summit distribution test" }),
    (err) => err.status === 409
  );

  const updated = await customersDemo.updateCustomer(created.data.id, {
    name: "Summit Distribution Updated",
    isActive: false,
  });
  assert.equal(updated.data.isActive, false);

  const listed = await customersDemo.listCustomers({ search: "Summit Distribution Updated" });
  assert.equal(listed.data.total, 1);
});

test("salesDemo enforces draft rules, stock reservation, atomic fulfillment, and cancellation release", async () => {
  await assert.rejects(
    () =>
      salesDemo.createSalesOrder({
        customerId: INACTIVE_CUSTOMER_ID,
        items: [
          {
            productId: PRODUCT_1_ID,
            warehouseId: WAREHOUSE_1_ID,
            quantity: "1",
            unitPrice: "180.00",
          },
        ],
      }),
    (err) => err.status === 400
  );

  // Create draft exceeding available stock and confirm -> should reject with 409
  const excessiveDraft = await salesDemo.createSalesOrder({
    customerId: ACTIVE_CUSTOMER_ID,
    items: [
      {
        productId: PRODUCT_1_ID,
        warehouseId: WAREHOUSE_1_ID,
        quantity: "99999",
        unitPrice: "180.00",
      },
    ],
  });
  await assert.rejects(
    () => salesDemo.confirmSalesOrder(excessiveDraft.data.id),
    (err) => err.status === 409
  );

  // Update draft to valid quantity, confirm -> ACTIVE reservation, then fulfill -> CONSUMED & duplicate blocked
  const updatedDraft = await salesDemo.updateSalesOrder(excessiveDraft.data.id, {
    customerId: ACTIVE_CUSTOMER_ID,
    items: [
      {
        productId: PRODUCT_1_ID,
        warehouseId: WAREHOUSE_1_ID,
        quantity: "2",
        unitPrice: "180.00",
      },
    ],
  });
  assert.equal(updatedDraft.data.total, "360.00");

  const confirmed = await salesDemo.confirmSalesOrder(updatedDraft.data.id);
  assert.equal(confirmed.data.status, "CONFIRMED");
  assert.equal(confirmed.data.items[0].reservation.status, "ACTIVE");

  const fulfilled = await salesDemo.fulfillSalesOrder(confirmed.data.id);
  assert.equal(fulfilled.data.status, "FULFILLED");
  assert.equal(fulfilled.data.items[0].reservation.status, "CONSUMED");

  await assert.rejects(
    () => salesDemo.fulfillSalesOrder(confirmed.data.id),
    (err) => err.status === 409
  );

  // Confirm another draft and cancel -> reservation RELEASED
  const cancelDraft = await salesDemo.createSalesOrder({
    customerId: ACTIVE_CUSTOMER_ID,
    items: [
      {
        productId: PRODUCT_2_ID,
        warehouseId: WAREHOUSE_1_ID,
        quantity: "2",
        unitPrice: "20.00",
      },
    ],
  });
  const confirmedForCancel = await salesDemo.confirmSalesOrder(cancelDraft.data.id);
  const cancelled = await salesDemo.cancelSalesOrder(confirmedForCancel.data.id);
  assert.equal(cancelled.data.status, "CANCELLED");
  assert.equal(cancelled.data.items[0].reservation.status, "RELEASED");
});
