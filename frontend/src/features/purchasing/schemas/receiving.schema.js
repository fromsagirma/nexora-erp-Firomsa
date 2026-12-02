import { z } from "zod";

const QTY_REGEX = /^\d{1,15}(\.\d{1,3})?$/;

export const receivingLineSchema = z.object({
  purchaseOrderItemId: z.string().uuid(),
  quantityReceived: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || (QTY_REGEX.test(v) && Number(v) >= 0),
      "Enter a valid non-negative decimal (up to 3 decimals)."
    ),
});

export const receivingSchema = z.object({
  purchaseOrderId: z.string().uuid("Select a purchase order."),
  warehouseId: z.string().uuid("Select a destination warehouse."),
  notes: z
    .string()
    .trim()
    .max(500, "Notes cannot exceed 500 characters.")
    .optional()
    .or(z.literal("")),
  items: z
    .array(receivingLineSchema)
    .min(1, "Purchase order must have at least one item.")
    .refine(
      (items) => items.some((item) => Number(item.quantityReceived || 0) > 0),
      "Enter a positive received quantity for at least one line item."
    ),
});

/**
 * Validates that no received quantity exceeds remaining ordered quantity.
 * Returns a map of itemIndex -> errorMessage, or null if valid.
 */
export function validateReceivingQuantities(lineValues = [], poItems = []) {
  const errors = {};
  let hasError = false;

  lineValues.forEach((line, index) => {
    const qty = Number(line.quantityReceived || 0);
    if (qty <= 0) return;

    const poItem = poItems.find((i) => i.id === line.purchaseOrderItemId);
    if (!poItem) return;

    const remaining = Number(poItem.quantityOrdered) - Number(poItem.quantityReceived || 0);
    if (qty > remaining) {
      errors[index] = `Exceeds remaining quantity (${remaining.toFixed(3)}).`;
      hasError = true;
    }
  });

  return hasError ? errors : null;
}
