import { prisma } from "../config/database.js";

/**
 * Validates and normalizes sort parameters.
 * @param {string} sort - Sort string like "name ASC"
 * @returns {Array} Prisma orderBy array
 * @throws {Error} - With status 400 for invalid sort field or direction
 */
function buildOrderBy(sort = "name ASC") {
  const allowedFields = ["name"];
  const allowedDirections = ["asc", "desc"];

  const sortParts = (sort || "name ASC").trim().split(/\s+/);
  const primaryField = sortParts[0] || "name";
  const primaryDirection = (sortParts[1] || "ASC").toLowerCase();

  if (!allowedFields.includes(primaryField)) {
    const error = new Error(`Unsupported sort field: ${primaryField}. Allowed: ${allowedFields.join(", ")}`);
    error.status = 400;
    throw error;
  }

  if (!allowedDirections.includes(primaryDirection)) {
    const error = new Error(`Unsupported sort direction: ${primaryDirection}. Allowed: asc, desc`);
    error.status = 400;
    throw error;
  }

  return [
    { [primaryField]: primaryDirection },
    { id: "asc" }, // Deterministic secondary sort
  ];
}

/**
 * Validates and normalizes pagination parameters.
 * @param {number|string} page - Page number
 * @param {number|string} limit - Items per page
 * @returns {Object} { page, limit }
 * @throws {Error} - With status 400 for invalid values
 */
function validatePagination(page, limit) {
  const pageNum = Number(page);
  const limitNum = Number(limit);

  if (!Number.isInteger(pageNum) || pageNum < 1) {
    const error = new Error("Page must be a positive integer.");
    error.status = 400;
    throw error;
  }

  if (!Number.isInteger(limitNum) || limitNum < 1) {
    const error = new Error("Limit must be a positive integer.");
    error.status = 400;
    throw error;
  }

  if (limitNum > 50) {
    const error = new Error("Limit cannot exceed 50.");
    error.status = 400;
    throw error;
  }

  return { page: pageNum, limit: limitNum };
}

/**
 * Lists categories with pagination, search, and stable sorting.
 * @param {Object} params - Query parameters
 * @param {number} [params.page=1] - Page number (1-indexed)
 * @param {number} [params.limit=10] - Items per page (max 50)
 * @param {string} [params.search] - Optional name search (contains)
 * @param {string} [params.sort='name ASC'] - Sort order
 * @returns {Promise<Object>} - Paged category list
 */
export async function listCategories({ page = 1, limit = 10, search, sort = "name ASC" } = {}) {
  // Validate pagination limits
  const { page: pageNum, limit: limitNum } = validatePagination(page, limit);

  // Build where filter for search
  const where = search
    ? {
        name: {
          contains: search,
          mode: "insensitive",
        },
      }
    : {};

  // Build orderBy with deterministic secondary sort
  const orderBy = buildOrderBy(sort);

  const [items, total] = await Promise.all([
    prisma.category.findMany({
      where,
      orderBy,
      skip: (pageNum - 1) * limitNum,
      take: limitNum,
    }),
    prisma.category.count({ where }),
  ]);

  const pages = Math.ceil(total / limitNum);

  return {
    items,
    total,
    page: pageNum,
    pages,
    limit: limitNum,
  };
}

/**
 * Creates a new category.
 * @param {Object} data - Category data { name, description? }
 * @param {string} data.name - Category name (trimmed, 2-100 chars)
 * @param {string} [data.description] - Optional category description (max 255 chars)
 * @returns {Promise<Object>} - Created category
 * @throws {Error} - With status 409 if name already exists
 */
export async function createCategory({ name, description }) {
  try {
    const category = await prisma.category.create({
      data: {
        name: name.trim(),
        description: description ? description.trim() : null,
      },
      select: {
        id: true,
        name: true,
        description: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return category;
  } catch (error) {
    if (error.code === "P2002") {
      const err = new Error("A category with this name already exists.");
      err.status = 409;
      throw err;
    }
    throw error;
  }
}

/**
 * Updates a category by ID (complete replacement semantics).
 * @param {string} id - Category UUID
 * @param {Object} data - Category data { name, description? }
 * @param {string} data.name - Required, must be trimmed 2-100 chars
 * @param {string} [data.description] - Optional description (max 255 chars); if omitted, set to null
 * @returns {Promise<Object>} - Updated category
 * @throws {Error} - With status 404 if not found, 409 if duplicate name
 */
export async function updateCategory(id, { name, description }) {
  // Validate that name is provided (complete replacement semantics)
  if (!name || name.trim().length === 0) {
    const error = new Error("Name is required for category update.");
    error.status = 400;
    throw error;
  }

  const trimmedName = name.trim();

  try {
    const category = await prisma.category.update({
      where: { id },
      data: {
        name: trimmedName,
        // Complete replacement: if description provided, use it (trimmed); if omitted, set to null
        description: description !== undefined ? description.trim() : null,
      },
      select: {
        id: true,
        name: true,
        description: true,
        updatedAt: true,
      },
    });

    return category;
  } catch (error) {
    if (error.code === "P2025") {
      const err = new Error("Category not found.");
      err.status = 404;
      throw err;
    }
    if (error.code === "P2002") {
      const err = new Error("A category with this name already exists.");
      err.status = 409;
      throw err;
    }
    throw error;
  }
}

/**
 * Retrieves a single category by ID.
 * @param {string} id - Category UUID
 * @returns {Promise<Object|null>} - Category or null
 */
export async function getCategoryById(id) {
  return prisma.category.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      description: true,
    },
  });
}