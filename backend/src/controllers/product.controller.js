import { z } from "zod";
import {
  listProducts,
  createProduct,
  updateProduct,
  updateProductStatus,
  getProductById,
} from "../services/product.service.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

/**
 * Validation schemas
 */

// Create product: sku, name required; description, unit, unitPrice optional
const createProductSchema = z.object({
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
  description: z.string().trim().optional(),
  unit: z
    .string()
    .trim()
    .min(1, "Unit must be at least 1 character.")
    .max(30, "Unit cannot exceed 30 characters.")
    .optional(),
  unitPrice: z
    .string()
    .trim()
    .regex(/^\d{1,16}(\.\d{1,2})?$/, "Price must be a non-negative decimal with at most 16 integer digits and at most 2 decimal places.")
    .optional()
    .or(z.number().transform((n) => n.toString()).refine((s) => /^\d{1,16}(\.\d{1,2})?$/.test(s), "Price must be a non-negative decimal with at most 16 integer digits and at most 2 decimal places.")),
  categoryId: z.string().uuid("Category ID must be a valid UUID."),
  isActive: z.boolean().optional(),
});

// Update product (complete replacement)
const updateProductSchema = z.object({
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
  description: z.string().trim().optional(),
  unit: z
    .string()
    .trim()
    .min(1, "Unit must be at least 1 character.")
    .max(30, "Unit cannot exceed 30 characters.")
    .optional(),
  unitPrice: z
    .string()
    .trim()
    .regex(/^\d{1,16}(\.\d{1,2})?$/, "Price must be a non-negative decimal with at most 16 integer digits and at most 2 decimal places.")
    .optional()
    .or(z.number().transform((n) => n.toString()).refine((s) => /^\d{1,16}(\.\d{1,2})?$/.test(s), "Price must be a non-negative decimal with at most 16 integer digits and at most 2 decimal places.")),
  categoryId: z.string().uuid("Category ID must be a valid UUID."),
  isActive: z.boolean({ required_error: "isActive is required for product update." }),
});

// Status patch schema
const statusPatchSchema = z.object({
  isActive: z.boolean({ required_error: "isActive is required." }),
});

/**
 * UUID v4 pattern for validation
 */
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Parses and validates a query parameter value to boolean.
 * Accepts literal "true" or "false" strings (case-insensitive).
 * @param {any} value - The raw query param value
 * @returns {boolean} - Parsed boolean
 * @throws {Error} - If value is not a valid boolean string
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
 * GET /api/products
 * Lists products with pagination, search, filters, and sorting.
 * Accessible to Admin, Manager, Sales, Warehouse.
 */
export async function getProductsController(req, res, next) {
  try {
    const { page = 1, limit = 10, search, categoryId, isActive, sort = "name ASC" } = req.query;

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

    // Validate categoryId format if provided
    if (categoryId !== undefined && categoryId !== null && categoryId !== "") {
      if (!uuidPattern.test(categoryId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid category ID format.",
          errors: [{ field: "categoryId", message: "Category ID must be a valid UUID." }],
        });
      }
    }

    // Build filter options
    const options = {
      page: pageNum,
      limit: limitNum,
      sort,
    };

    if (search) {
      options.search = search;
    }

    if (categoryId) {
      options.categoryId = categoryId;
    }

    if (isActiveParsed !== undefined) {
      options.isActive = isActiveParsed;
    }

    const result = await listProducts(options);

    res.status(200).json({
      success: true,
      message: "Products retrieved successfully.",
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
 * POST /api/products
 * Creates a new product.
 * Accessible only to administrators and managers.
 */
export async function createProductController(req, res, next) {
  try {
    // 1. Validate incoming request data
    const validation = createProductSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid product information.",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const { sku, name, description, unit, unitPrice, categoryId, isActive } = validation.data;

    // 2. Call the service to create the product
    const product = await createProduct({
      sku,
      name,
      description,
      unit,
      unitPrice,
      categoryId,
      isActive,
    });

    // 3. Return the newly created product
    res.status(201).json({
      success: true,
      message: "Product created successfully.",
      data: product,
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "A product with this SKU already exists.",
      });
    }
    if (error.code === "P2003") {
      return res.status(400).json({
        success: false,
        message: "Referenced category does not exist.",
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
 * PUT /api/products/:id
 * Updates a product by ID (complete replacement semantics).
 * Accessible only to administrators and managers.
 */
export async function updateProductController(req, res, next) {
  try {
    // 1. Validate the UUID format
    const productId = req.params.id;

    if (!uuidPattern.test(productId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID format.",
        errors: [{ field: "id", message: "Product ID must be a valid UUID." }],
      });
    }

    // 2. Validate incoming request data (complete replacement)
    const validation = updateProductSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid product information.",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const { sku, name, description, unit, unitPrice, categoryId, isActive } = validation.data;

    // 3. Call the service to update the product
    const product = await updateProduct(productId, {
      sku,
      name,
      description,
      unit,
      unitPrice,
      categoryId,
      isActive,
    });

    // 4. Return the updated product
    res.status(200).json({
      success: true,
      message: "Product updated successfully.",
      data: product,
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "A product with this SKU already exists.",
      });
    }
    if (error.code === "P2025") {
      return res.status(404).json({
        success: false,
        message: "Product not found.",
      });
    }
    if (error.code === "P2003") {
      return res.status(400).json({
        success: false,
        message: "Referenced category does not exist.",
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
 * PATCH /api/products/:id/status
 * Updates product active status.
 * Accessible only to administrators and managers.
 */
export async function updateProductStatusController(req, res, next) {
  try {
    // 1. Validate the UUID format
    const productId = req.params.id;

    if (!uuidPattern.test(productId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID format.",
        errors: [{ field: "id", message: "Product ID must be a valid UUID." }],
      });
    }

    // 2. Validate incoming request data
    const validation = statusPatchSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid request body.",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const { isActive } = validation.data;

    // 3. Call the service to update the status
    const result = await updateProductStatus(productId, isActive);

    // 4. Return the updated status
    res.status(200).json({
      success: true,
      message: "Product status updated successfully.",
      data: result,
    });
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({
        success: false,
        message: "Product not found.",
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