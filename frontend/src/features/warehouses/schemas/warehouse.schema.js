import { z } from "zod";

export const warehouseSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Warehouse name is required.")
    .max(120, "Warehouse name cannot exceed 120 characters."),
  location: z
    .string()
    .trim()
    .max(255, "Location cannot exceed 255 characters.")
    .optional()
    .or(z.literal("")),
  isActive: z.boolean().default(true),
});
