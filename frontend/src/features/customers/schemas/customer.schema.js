import { z } from "zod";

export const customerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Customer name is required.")
    .max(150, "Customer name cannot exceed 150 characters."),
  email: z
    .string()
    .trim()
    .max(255, "Email cannot exceed 255 characters.")
    .refine((val) => val === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), {
      message: "Enter a valid email address.",
    })
    .optional()
    .or(z.literal("")),
  phone: z
    .string()
    .trim()
    .max(30, "Phone cannot exceed 30 characters.")
    .optional()
    .or(z.literal("")),
  address: z
    .string()
    .trim()
    .max(500, "Address cannot exceed 500 characters.")
    .optional()
    .or(z.literal("")),
  isActive: z.boolean().default(true),
});
