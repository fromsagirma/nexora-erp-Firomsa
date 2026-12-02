import { z } from "zod";

const QTY_REGEX = /^\d{1,15}(\.\d{1,3})?$/;
const COST_REGEX = /^\d{1,16}(\.\d{1,2})?$/;

export const purchaseOrderItemSchema = z.object({
  productId: z.string().uuid("Select a valid product."),
  quantityOrdered: z
    .string()
    .trim()
    .min(1, "Quantity is required.")
    .regex(QTY_REGEX, "Positive decimal with up to 3 decimal places.")
    .refine((v) => Number(v) > 0, "Quantity must be greater than zero."),
  unitCost: z
    .string()
    .trim()
    .min(1, "Unit cost is required.")
    .regex(COST_REGEX, "Non-negative USD amount with up to 2 decimal places."),
});

export const purchaseOrderSchema = z
  .object({
    supplierId: z.string().uuid("Select a supplier."),
    items: z
      .array(purchaseOrderItemSchema)
      .min(1, "Add at least one product line item."),
  })
  .superRefine((data, ctx) => {
    const seen = new Set();
    data.items.forEach((item, index) => {
      if (item.productId) {
        if (seen.has(item.productId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Duplicate product in the same purchase order.",
            path: ["items", index, "productId"],
          });
        }
        seen.add(item.productId);
      }
    });
  });

export function calculateOrderTotals(items = []) {
  let totalQuantity = 0;
  let totalAmount = 0;

  for (const item of items) {
    const qty = Number(item.quantityOrdered || 0);
    const cost = Number(item.unitCost || 0);
    if (!Number.isNaN(qty) && qty > 0) {
      totalQuantity += qty;
      if (!Number.isNaN(cost) && cost >= 0) {
        totalAmount += qty * cost;
      }
    }
  }

  return {
    totalQuantity: totalQuantity.toFixed(3),
    totalAmount: totalAmount.toFixed(2),
  };
}
