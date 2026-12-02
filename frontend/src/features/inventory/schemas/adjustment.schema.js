import { z } from "zod";

export const QUANTITY_REGEX = /^\d{1,15}(\.\d{1,3})?$/;

export const adjustmentSchema = z.object({
  productId: z.string().uuid("Select a valid product."),
  warehouseId: z.string().uuid("Select a valid warehouse."),
  type: z.enum(["ADJUSTMENT_IN", "ADJUSTMENT_OUT"], {
    required_error: "Select an adjustment type.",
  }),
  quantity: z
    .string()
    .trim()
    .min(1, "Quantity is required.")
    .regex(
      QUANTITY_REGEX,
      "Quantity must be a positive decimal with up to 3 decimal places."
    )
    .refine((val) => Number(val) > 0, "Quantity must be greater than zero."),
  notes: z
    .string()
    .trim()
    .min(1, "Reason / notes are required for audit traceability.")
    .max(500, "Reason cannot exceed 500 characters."),
});

/**
 * Validates that an ADJUSTMENT_OUT quantity does not exceed available stock
 * (which would reduce onHand below reserved).
 */
export function validateAdjustmentBalance(type, quantityStr, availableStr) {
  if (type !== "ADJUSTMENT_OUT") {
    return null;
  }
  const qty = Number(quantityStr);
  const available = Number(availableStr ?? 0);
  if (Number.isNaN(qty) || qty <= 0) {
    return null;
  }
  if (qty > available) {
    return `Decrease (${qty.toFixed(3)}) exceeds available stock (${available.toFixed(3)}). On-hand cannot drop below reserved quantity.`;
  }
  return null;
}
