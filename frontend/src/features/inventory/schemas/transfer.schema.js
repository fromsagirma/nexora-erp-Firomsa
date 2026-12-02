import { z } from "zod";
import { QUANTITY_REGEX } from "./adjustment.schema.js";

export const transferSchema = z
  .object({
    productId: z.string().uuid("Select a valid product."),
    fromWarehouseId: z.string().uuid("Select a valid source warehouse."),
    toWarehouseId: z.string().uuid("Select a valid destination warehouse."),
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
      .max(500, "Notes cannot exceed 500 characters.")
      .optional()
      .or(z.literal("")),
  })
  .refine((data) => data.fromWarehouseId !== data.toWarehouseId, {
    message: "Source and destination warehouses must be different.",
    path: ["toWarehouseId"],
  });

/**
 * Validates that a transfer quantity does not exceed available stock at the source warehouse.
 */
export function validateTransferBalance(quantityStr, sourceAvailableStr) {
  const qty = Number(quantityStr);
  const available = Number(sourceAvailableStr ?? 0);
  if (Number.isNaN(qty) || qty <= 0) {
    return null;
  }
  if (qty > available) {
    return `Transfer quantity (${qty.toFixed(3)}) exceeds source available stock (${available.toFixed(3)}).`;
  }
  return null;
}
