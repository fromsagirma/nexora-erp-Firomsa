import { prisma } from "../config/database.js";

/**
 * Validates and normalizes sort parameters for warehouses.
 * @param {string} sort - Sort string like "name ASC"
 * @returns {Array} Prisma orderBy array
 * @throws {Error} - With status 400 for invalid sort field or direction
 */
function buildOrderBy(sort = "name ASC") {
  const allowedFields = ["name", "createdAt", "updatedAt"];
  const allowedDirections = ["asc", "desc"];

  const sortParts = (sort || "name ASC").trim().split(/\s+/);

  if (sortParts.length > 2) {
    const error = new Error("Malformed sort expression. Format should be 'field direction' (e.g. 'name ASC').");
    error.status = 400;
    throw error;
  }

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
 * Parses and validates a query parameter value to boolean.
 * Accepts literal "true" or "false" strings (case-insensitive).
 * @param {any} value - The raw query param value
 * @returns {boolean|null} - Parsed boolean or null if not provided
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
 * Lists warehouses with pagination, search, isActive filter, and sorting.
 * @param {Object} params - Query parameters
 * @returns {Promise<Object>} - Paged warehouse list
 */
export async function listWarehouses({ page = 1, limit = 10, search, isActive, sort = "name ASC" } = {}) {
  const { page: pageNum, limit: limitNum } = validatePagination(page, limit);

  const where = {};

  if (search) {
    const trimmedSearch = search.trim();
    where.OR = [
      { name: { contains: trimmedSearch, mode: "insensitive" } },
      { location: { contains: trimmedSearch, mode: "insensitive" } },
    ];
  }

  if (isActive !== undefined && isActive !== null && isActive !== "") {
    if (typeof isActive === "boolean") {
      where.isActive = isActive;
    } else {
      const lower = String(isActive).toLowerCase().trim();
      if (lower === "true") {
        where.isActive = true;
      } else if (lower === "false") {
        where.isActive = false;
      } else {
        const error = new Error("isActive must be true or false.");
        error.status = 400;
        throw error;
      }
    }
  }

  const orderBy = buildOrderBy(sort);

  const [items, total] = await Promise.all([
    prisma.warehouse.findMany({
      where,
      orderBy,
      skip: (pageNum - 1) * limitNum,
      take: limitNum,
    }),
    prisma.warehouse.count({ where }),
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
 * Creates a new warehouse.
 * @param {Object} data - Warehouse data { name, location?, isActive? }
 * @returns {Promise<Object>} - Created warehouse
 * @throws {Error} - With status 409 if name already exists
 */
export async function createWarehouse({ name, location, isActive }) {
  try {
    const warehouse = await prisma.warehouse.create({
      data: {
        name: name.trim(),
        location: location,
        isActive: isActive !== undefined ? Boolean(isActive) : true,
      },
      select: {
        id: true,
        name: true,
        location: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return warehouse;
  } catch (error) {
    if (error.code === "P2002") {
      const err = new Error("A warehouse with this name already exists.");
      err.status = 409;
      throw err;
    }
    throw error;
  }
}

/**
 * Updates a warehouse by ID (complete replacement semantics).
 * @param {string} id - Warehouse UUID
 * @param {Object} data - Warehouse data { name, location?, isActive }
 * @param {boolean} data.isActive - Required, must be actual boolean
 * @returns {Promise<Object>} - Updated warehouse
 * @throws {Error} - With status 404 if not found, 409 if duplicate name, 400 if invalid isActive
 */
export async function updateWarehouse(id, { name, location, isActive }) {
  // Explicit boolean validation - no silent coercion
  if (typeof isActive !== "boolean") {
    const err = new Error("isActive must be a boolean.");
    err.status = 400;
    throw err;
  }

  try {
    const warehouse = await prisma.warehouse.update({
      where: { id },
      data: {
        name: name.trim(),
        location: location ?? null,
        isActive: Boolean(isActive),
      },
      select: {
        id: true,
        name: true,
        location: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return warehouse;
  } catch (error) {
    if (error.code === "P2025") {
      const err = new Error("Warehouse not found.");
      err.status = 404;
      throw err;
    }
    if (error.code === "P2002") {
      const err = new Error("A warehouse with this name already exists.");
      err.status = 409;
      throw err;
    }
    throw error;
  }
}

/**
 * Retrieves a single warehouse by ID (for reference).
 * @param {string} id - Warehouse UUID
 * @returns {Promise<Object|null>} - Warehouse or null
 */
export async function getWarehouseById(id) {
  return prisma.warehouse.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      location: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}