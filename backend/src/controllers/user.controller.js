
import { z } from "zod";
import {
  createEmployee,
  listEmployees,
  updateEmployee,
  updateEmployeeStatus,
} from "../services/user.service.js";

// Validate employee creation requests.
const createEmployeeSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must contain at least 2 characters.")
    .max(150, "Full name cannot exceed 150 characters."),

  email: z
    .string()
    .trim()
    .email("Please provide a valid email address.")
    .max(255, "Email cannot exceed 255 characters.")
    .transform((value) => value.toLowerCase()),

  password: z
    .string()
    .min(12, "Password must contain at least 12 characters.")
    .refine(
      (value) => Buffer.byteLength(value, "utf8") <= 72,
      "Password cannot exceed 72 bytes."
    ),

  role: z.enum(["Admin", "Manager", "Sales", "Warehouse"], {
    error: "Role must be Admin, Manager, Sales, or Warehouse.",
  }),
});

/**
 * POST /api/users
 * Creates a new employee.
 * Accessible only to administrators through the protected route.
 */
export async function createEmployeeController(req, res, next) {
  try {
    // 1. Validate incoming request data.
    const validation = createEmployeeSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee information.",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    // 2. Call the service to create the employee.
    const employee = await createEmployee(validation.data);

    // 3. Return the newly created employee.
    return res.status(201).json({
      success: true,
      message: "Employee created successfully.",
      data: employee,
    });
  } catch (error) {
    return next(error);
  }
}

const uuidSchema = z.string().uuid("Invalid user ID.");

const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(10),
  search: z.string().trim().optional(),
  role: z.enum(["Admin", "Manager", "Sales", "Warehouse"]).optional(),
  isActive: z
    .union([z.literal("true"), z.literal("false"), z.boolean()])
    .optional()
    .transform((v) => (v === "true" || v === true ? true : v === "false" || v === false ? false : undefined)),
});

const updateEmployeeSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must contain at least 2 characters.")
    .max(150, "Full name cannot exceed 150 characters."),
  role: z.enum(["Admin", "Manager", "Sales", "Warehouse"]),
  isActive: z.boolean().optional(),
});

const updateStatusSchema = z.object({
  isActive: z.boolean(),
});

export async function listEmployeesController(req, res, next) {
  try {
    const parsed = listUsersQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid user query parameters.",
        errors: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      });
    }
    const data = await listEmployees(parsed.data);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function updateEmployeeController(req, res, next) {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      return res.status(400).json({ success: false, message: "Invalid user ID." });
    }
    const parsed = updateEmployeeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee update payload.",
        errors: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      });
    }
    const data = await updateEmployee(idCheck.data, parsed.data, req.user?.id ?? null);
    return res.status(200).json({
      success: true,
      message: "Employee updated successfully.",
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateEmployeeStatusController(req, res, next) {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      return res.status(400).json({ success: false, message: "Invalid user ID." });
    }
    const parsed = updateStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid status payload.",
        errors: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      });
    }
    const data = await updateEmployeeStatus(idCheck.data, parsed.data.isActive, req.user?.id ?? null);
    return res.status(200).json({
      success: true,
      message: "Employee status updated successfully.",
      data,
    });
  } catch (error) {
    return next(error);
  }
}
