import { z } from "zod";

export const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters.")
    .max(100, "Name cannot exceed 100 characters."),
  description: z
    .string()
    .trim()
    .max(255, "Description cannot exceed 255 characters.")
    .optional()
    .or(z.literal("")),
});
