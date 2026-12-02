import { z } from "zod";

const QTY_REGEX = /^\d{1,15}(\.\d{1,3})?$/;
const PRICE_REGEX = /^\d{1,16}(\.\d{1,2})?$/;

export const SALES_ORDER_STATUSES = ["DRAFT", "CONFIRMED", "FULFILLED", "CANCELLED"];

export const salesOrderItemSchema = z.object({
  productId: z.string().uuid("Select a valid product."),
  warehouseId: z.string().uuid("Select a valid warehouse."),
  quantity: z
    .string()
    .trim()
    .min(1, "Quantity is required.")
    .regex(QTY_REGEX, "Positive decimal with up to 3 decimal places.")
    .refine((v) => Number(v) > 0, "Quantity must be greater than zero."),
  unitPrice: z
    .string()
    .trim()
    .min(1, "Unit price is required.")
    .regex(PRICE_REGEX, "Non-negative USD amount with up to 2 decimal places."),
});

export const salesOrderSchema = z
  .object({
    customerId: z.string().uuid("Select a customer."),
    items: z
      .array(salesOrderItemSchema)
      .min(1, "Add at least one sales order line item."),
  })
  .superRefine((data, ctx) => {
    const seen = new Set();
    data.items.forEach((item, index) => {
      if (item.productId && item.warehouseId) {
        const key = `${item.productId}:${item.warehouseId}`;
        if (seen.has(key)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Duplicate product and warehouse combination in the same order.",
            path: ["items", index, "productId"],
          });
        }
        seen.add(key);
      }
    });
  });

export function calculateSalesOrderTotals(items = []) {
  let totalQuantity = 0;
  let totalAmount = 0;

  for (const item of items) {
    const qty = Number(item.quantity || 0);
    const price = Number(item.unitPrice || 0);
    if (!Number.isNaN(qty) && qty > 0) {
      totalQuantity += qty;
      if (!Number.isNaN(price) && price >= 0) {
        totalAmount += qty * price;
      }
    }
  }

  return {
    totalQuantity: totalQuantity.toFixed(3),
    totalAmount: totalAmount.toFixed(2),
  };
}

export function formatUsd(value) {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return "$0.00";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function getSalesOrderStatusProps(status) {
  switch (status) {
    case "DRAFT":
      return { status: "neutral", label: "Draft" };
    case "CONFIRMED":
      return { status: "info", label: "Confirmed" };
    case "FULFILLED":
      return { status: "success", label: "Fulfilled" };
    case "CANCELLED":
      return { status: "destructive", label: "Cancelled" };
    default:
      return { status: "neutral", label: status || "Unknown" };
  }
}
