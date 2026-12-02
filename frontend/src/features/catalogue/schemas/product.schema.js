import { z } from "zod";

const PRICE_REGEX = /^\d{1,16}(\.\d{1,2})?$/;

export const productSchema = z.object({
  sku: z
    .string()
    .trim()
    .min(1, "SKU is required.")
    .max(80, "SKU cannot exceed 80 characters."),
  name: z
    .string()
    .trim()
    .min(1, "Name is required.")
    .max(150, "Name cannot exceed 150 characters."),
  description: z.string().trim().optional().or(z.literal("")),
  unit: z
    .string()
    .trim()
    .max(30, "Unit cannot exceed 30 characters.")
    .optional()
    .or(z.literal("")),
  unitPrice: z
    .string()
    .trim()
    .refine(
      (val) => val === "" || PRICE_REGEX.test(val),
      "Price must be a non-negative decimal with up to 2 decimal places."
    )
    .optional()
    .or(z.literal("")),
  categoryId: z.string().uuid("Please select a category."),
  isActive: z.boolean().default(true),
});
