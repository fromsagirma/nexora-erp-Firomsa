import { z } from "zod";

export const USER_ROLES = ["Admin", "Manager", "Sales", "Warehouse"];

export const createUserSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(150, "Full name cannot exceed 150 characters."),
  email: z
    .string()
    .trim()
    .email("Enter a valid email address.")
    .max(255, "Email cannot exceed 255 characters."),
  password: z
    .string()
    .min(12, "Password must be at least 12 characters.")
    .max(72, "Password cannot exceed 72 characters."),
  role: z.enum(USER_ROLES),
});

export const updateUserSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(150, "Full name cannot exceed 150 characters."),
  role: z.enum(USER_ROLES),
  isActive: z.boolean().default(true),
});
