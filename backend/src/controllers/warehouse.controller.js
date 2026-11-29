import { z } from "zod";
import {
  listWarehouses,
  createWarehouse,
  updateWarehouse,
  getWarehouseById,
} from "../services/warehouse.service.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

/**
 * UUID v4 pattern for validation (consistent with existing APIs)
 */
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Normalizes location field:
 * - Returns null for undefined, null, empty string, or whitespace-only strings
 * - Returns trimmed string if non-empty
 * - Throws if value is not a string type
 */
function normalizeLocation(value) {
  if (value === undefined || value === null) {
    return null;
  }

  // Check if it's actually a string (Zod type validation)
  if (typeof value !== "string") {
    return null; // Let Zod handle type error
  }

  const trimmed = value.trim();
  // Empty or whitespace-only becomes null
  if (trimmed === "") {
    return null;
  }

  return trimmed;
}

// Create schema - Zod 4 compatible
const createWarehouseSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required.")
    .max(120, "Name cannot exceed 120 characters."),
  location: z
    .string()
    .trim()
    .max(255, "Location cannot exceed 255 characters.")
    .optional()
    .transform((val) => (val === "" ? null : val)),
  isActive: z.boolean().optional(),
});

// Update schema - Zod 4 with error customization for required field
const updateWarehouseSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required for warehouse update.")
    .max(120, "Name cannot exceed 120 characters."),
  location: z
    .string()
    .trim()
    .max(255, "Location cannot exceed 255 characters.")
    .optional()
    .transform((val) => (val === "" ? null : val)),
  isActive: z.boolean(),
});

/**
 * Parses and validates a query parameter value to boolean.
 * Accepts literal "true" or "false" strings (case-insensitive).
 * @param {any} value - The raw query param value
 * @returns {boolean|null} - Parsed boolean or null if not provided
 */
function parseBooleanQueryParam(value) {
  if (value === true || value === false) {
    return Boolean(value);
  }
  const lower = String(value).toLowerCase().trim();
  if (lower === "true") return true;
  if (lower === "false") return false;
  return null;
}

/**
 * GET /api/warehouses
 * Lists warehouses with pagination, search, isActive filter, and sorting.
 * Includes inactive warehouses by default unless filtered.
 * Accessible to Admin, Manager, Sales, Warehouse.
 */
export async function getWarehousesController(req, res, next) {
  try {
    const { page = 1, limit = 10, search, isActive, sort = "name ASC" } = req.query;

    // Validate pagination params
    const pageNum = Number(page);
    const limitNum = Number(limit);

    if (!Number.isInteger(pageNum) || pageNum < 1) {
      return res.status(400).json({
        success: false,
        message: "Page must be a positive integer.",
      });
    }

    if (!Number.isInteger(limitNum) || limitNum < 1) {
      return res.status(400).json({
        success: false,
        message: "Limit must be a positive integer.",
      });
    }

    if (limitNum > 50) {
      return res.status(400).json({
        success: false,
        message: "Limit cannot exceed 50.",
      });
    }

    // Validate isActive if provided
    let isActiveParsed = undefined;
    if (isActive !== undefined && isActive !== null && isActive !== "") {
      isActiveParsed = parseBooleanQueryParam(isActive);
      if (isActiveParsed === null) {
        return res.status(400).json({
          success: false,
          message: "isActive must be true or false.",
        });
      }
    }

    const result = await listWarehouses({
      page: pageNum,
      limit: limitNum,
      search: search || undefined,
      isActive: isActiveParsed,
      sort,
    });

    res.status(200).json({
      success: true,
      message: "Warehouses retrieved successfully.",
      data: result,
    });
  } catch (error) {
    if (error.status === 400) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }
    return next(error);
  }
}

/**
 * POST /api/warehouses
 * Creates a new warehouse.
 * Accessible only to administrators.
 */
export async function createWarehouseController(req, res, next) {
  try {
    // 1. Validate incoming request data
    const validation = createWarehouseSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid warehouse information.",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const { name, location, isActive } = validation.data;

    // 2. Call the service to create the warehouse
    const warehouse = await createWarehouse({
      name,
      location,
      isActive,
    });

    // 3. Return the newly created warehouse
    res.status(201).json({
      success: true,
      message: "Warehouse created successfully.",
      data: warehouse,
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "A warehouse with this name already exists.",
      });
    }
    if (error.status) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
      });
    }
    return next(error);
  }
}

/**
 * PUT /api/warehouses/:id
 * Updates a warehouse by ID (complete replacement semantics).
 * Accessible only to administrators.
 */
export async function updateWarehouseController(req, res, next) {
  try {
    // 1. Validate the UUID format
    const warehouseId = req.params.id;

    if (!uuidPattern.test(warehouseId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid warehouse ID format.",
        errors: [{ field: "id", message: "Warehouse ID must be a valid UUID." }],
      });
    }

    // 2. Validate incoming request data (complete replacement)
    const validation = updateWarehouseSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid warehouse information.",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const { name, location, isActive } = validation.data;

    // 3. Call the service to update the warehouse
    const warehouse = await updateWarehouse(warehouseId, {
      name,
      location,
      isActive,
    });

    // 4. Return the updated warehouse
    res.status(200).json({
      success: true,
      message: "Warehouse updated successfully.",
      data: warehouse,
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "A warehouse with this name already exists.",
      });
    }
    if (error.code === "P2025") {
      return res.status(404).json({
        success: false,
        message: "Warehouse not found.",
      });
    }
    if (error.status) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
      });
    }
    return next(error);
  }
}