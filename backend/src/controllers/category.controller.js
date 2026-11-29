import { z } from "zod";
import {
  listCategories,
  createCategory,
  updateCategory,
  getCategoryById,
} from "../services/category.service.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

/**
 * Validation schemas
 */

// Create category: name required, description optional (max 255 per Prisma schema)
const createCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters.")
    .max(100, "Name cannot exceed 100 characters."),
  description: z
    .string()
    .trim()
    .max(255, "Description cannot exceed 255 characters.")
    .optional(),
});

// Update category: name required (complete replacement), description optional (max 255)
const updateCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters.")
    .max(100, "Name cannot exceed 100 characters."),
  description: z
    .string()
    .trim()
    .max(255, "Description cannot exceed 255 characters.")
    .optional(),
});

/**
 * GET /api/categories
 * Lists categories with pagination, search, and sorting.
 * Accessible to all authenticated roles: Admin, Manager, Sales, Warehouse.
 */
export async function getCategoriesController(req, res, next) {
  try {
    const { page = 1, limit = 10, search, sort = "name ASC" } = req.query;

    // Validate pagination params before passing to service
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

    const result = await listCategories({
      page: pageNum,
      limit: limitNum,
      search: search || undefined,
      sort: sort || undefined,
    });

    res.status(200).json({
      success: true,
      message: "Categories retrieved successfully.",
      data: {
        items: result.items,
        total: result.total,
        page: result.page,
        pages: result.pages,
        limit: result.limit,
      },
    });
  } catch (error) {
    // Handle sort validation errors from service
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
 * POST /api/categories
 * Creates a new category.
 * Accessible only to administrators through the protected route.
 */
export async function createCategoryController(req, res, next) {
  try {
    // 1. Validate incoming request data.
    const validation = createCategorySchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid category information.",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const { name, description } = validation.data;

    // 2. Call the service to create the category.
    const category = await createCategory({ name, description });

    // 3. Return the newly created category.
    res.status(201).json({
      success: true,
      message: "Category created successfully.",
      data: category,
    });
  } catch (error) {
    // Handle duplicate name (Prisma P2002)
    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "A category with this name already exists.",
      });
    }
    // Handle other service errors with status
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
 * PUT /api/categories/:id
 * Updates a category by ID (complete replacement semantics).
 * Accessible only to administrators through the protected route.
 */
export async function updateCategoryController(req, res, next) {
  try {
    // 1. Validate the UUID format
    const categoryId = req.params.id;

    // Simple UUID v4 format check (8-4-4-4-12 hex pattern)
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidPattern.test(categoryId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID format.",
        errors: [{ field: "id", message: "Category ID must be a valid UUID." }],
      });
    }

    // 2. Validate incoming request data (complete replacement)
    const validation = updateCategorySchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid category information.",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const { name, description } = validation.data;

    // 3. Call the service to update the category
    // Service handles: P2025 -> 404, P2002 -> 409, and returns updated category
    const category = await updateCategory(categoryId, { name, description });

    // 4. Return the updated category
    res.status(200).json({
      success: true,
      message: "Category updated successfully.",
      data: category,
    });
  } catch (error) {
    // Handle Prisma errors explicitly
    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "A category with this name already exists.",
      });
    }
    if (error.code === "P2025") {
      return res.status(404).json({
        success: false,
        message: "Category not found.",
      });
    }
    // Handle other service errors with status
    if (error.status) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
      });
    }
    return next(error);
  }
}