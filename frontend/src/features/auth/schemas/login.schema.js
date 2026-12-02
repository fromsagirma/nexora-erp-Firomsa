import { z } from "zod";

/**
 * Provisional frontend login validation schema.
 *
 * Assumptions pending final backend contract confirmation in Phase 5B:
 * - Identifier field is `email` (trimmed, required, valid email format).
 * - Password field requires a non-empty string with no frontend complexity rules.
 */
export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email address is required.")
    .email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});
