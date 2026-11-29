import { prisma } from "../config/database.js";
import { Prisma } from "@prisma/client";
const Decimal = Prisma.Decimal;

/**
 * Validates and normalizes sort parameters for products.
 * @param {string} sort - Sort string like "name ASC"
 * @returns {Array} Prisma orderBy array
 * @throws {Error} - With status 400 for invalid sort field or direction
 */
function buildOrderBy(sort = "name ASC") {
  const allowedFields = ["name", "sku", "unitPrice", "createdAt"];
  const allowedDirections = ["asc", "desc"];

  const sortParts = (sort || "name ASC").trim().split(/\s+/);

  // Reject extra tokens or malformed sort expressions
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
 * Validates unitPrice string format and Decimal precision.
 * Enforces Decimal(18,2): max 16 integer digits, max 2 fractional digits, non-negative.
 * @param {string} value - Decimal string
 * @returns {Decimal} Validated Decimal instance
 * @throws {Error} - With status 400 if invalid
 */
function validateAndParseDecimalPrice(value) {
  // undefined (omitted optional field) -> default to Decimal zero
  if (value === undefined) {
    return new Decimal(0);
  }

  // Explicit null is not allowed - reject
  if (value === null) {
    const error = new Error("Price cannot be null.");
    error.status = 400;
    throw error;
  }

  const strValue = String(value).trim();

  // Empty string or whitespace-only after trim -> reject
  if (strValue === "") {
    const error = new Error("Price cannot be an empty string.");
    error.status = 400;
    throw error;
  }

  // Regex: 1-16 integer digits, optional decimal point with 1-2 fractional digits
  const decimalRegex = /^\d{1,16}(\.\d{1,2})?$/;
  if (!decimalRegex.test(strValue)) {
    const error = new Error("Price must be a non-negative decimal with at most 16 integer digits and at most 2 decimal places.");
    error.status = 400;
    throw error;
  }

  const dec = new Decimal(strValue);

  if (dec.isNegative()) {
    const error = new Error("Price cannot be negative.");
    error.status = 400;
    throw error;
  }

  if (dec.decimalPlaces() > 2) {
    const error = new Error("Price cannot have more than 2 decimal places.");
    error.status = 400;
    throw error;
  }

  return dec;
}

/**
 * Serializes Decimal unitPrice to string for safe JSON transport.
 * @param {Object} product - Product object from Prisma
 * @returns {Object} Product with serialized price
 */
function serializeProduct(product) {
  if (!product) return null;
  return {
    ...product,
    unitPrice: product.unitPrice ? product.unitPrice.toString() : "0",
  };
}

/**
 * Serializes a list of products.
 * @param {Array} products - Array of products from Prisma
 * @returns {Array} Serialized products
 */
function serializeProducts(products) {
  return products.map(serializeProduct);
}

/**
 * Lists products with pagination, search, category/isActive filtering, and sorting.
 * @param {Object} params - Query parameters
 * @returns {Promise<Object>} - Paged product list
 */
export async function listProducts({ page = 1, limit = 10, search, categoryId, isActive, sort = "name ASC" } = {}) {
  // Validate pagination limits
  const { page: pageNum, limit: limitNum } = validatePagination(page, limit);

  // Build where filter
  const where = {};

  if (search) {
    const trimmedSearch = search.trim();
    where.OR = [
      { name: { contains: trimmedSearch, mode: "insensitive" } },
      { sku: { contains: trimmedSearch, mode: "insensitive" } },
      { description: { contains: trimmedSearch, mode: "insensitive" } },
    ];
  }

  if (categoryId) {
    where.categoryId = categoryId;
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

  // Build orderBy with deterministic secondary sort
  const orderBy = buildOrderBy(sort);

  const [items, total] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy,
      skip: (pageNum - 1) * limitNum,
      take: limitNum,
      include: {
        category: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    }),
    prisma.product.count({ where }),
  ]);

  const pages = Math.ceil(total / limitNum);

  return {
    items: serializeProducts(items),
    total,
    page: pageNum,
    pages,
    limit: limitNum,
  };
}

/**
 * Creates a new product.
 * @param {Object} data - Product data
 * @returns {Promise<Object>} - Created product with category relation
 */
export async function createProduct(data) {
  const {
    sku,
    name,
    description,
    unit,
    unitPrice,
    categoryId,
    isActive,
  } = data;

  const parsedUnitPrice = validateAndParseDecimalPrice(unitPrice);

  try {
    const product = await prisma.product.create({
      data: {
        sku: sku.trim(),
        name: name.trim(),
        description: description && description.trim() ? description.trim() : null,
        unit: unit && unit.trim() ? unit.trim() : "piece",
        unitPrice: parsedUnitPrice,
        categoryId,
        isActive: isActive !== undefined ? Boolean(isActive) : true,
      },
      include: {
        category: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return serializeProduct(product);
  } catch (error) {
    if (error.code === "P2002") {
      const err = new Error("A product with this SKU already exists.");
      err.status = 409;
      throw err;
    }
    if (error.code === "P2003") {
      // Check if the foreign key failure specifically targets categoryId
      const fieldName = error.meta?.field_name || "";
      // Exact matching for known metadata values only
      if (fieldName === "categoryId" || fieldName === "products_categoryId_fkey") {
        const err = new Error("Referenced category does not exist.");
        err.status = 400;
        throw err;
      }
      // For any other or unrecognized FK failure, rethrow the original error
      // so the centralized handler treats it as an unexpected server error
      throw error;
    }
    throw error;
  }
}

/**
 * Updates a product by ID (complete replacement semantics).
 * @param {string} id - Product UUID
 * @param {Object} data - Product data
 * @returns {Promise<Object>} - Updated product with category relation
 */
export async function updateProduct(id, data) {
  const {
    sku,
    name,
    description,
    unit,
    unitPrice,
    categoryId,
    isActive,
  } = data;

  // Explicit boolean validation - no silent coercion
  if (typeof isActive !== "boolean") {
    const err = new Error("isActive must be a boolean.");
    err.status = 400;
    throw err;
  }

  const parsedUnitPrice = validateAndParseDecimalPrice(unitPrice);

  try {
    const product = await prisma.product.update({
      where: { id },
      data: {
        sku: sku.trim(),
        name: name.trim(),
        description: description && description.trim() ? description.trim() : null,
        unit: unit && unit.trim() ? unit.trim() : "piece",
        unitPrice: parsedUnitPrice,
        categoryId,
        isActive,
      },
      include: {
        category: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return serializeProduct(product);
  } catch (error) {
    if (error.code === "P2025") {
      const err = new Error("Product not found.");
      err.status = 404;
      throw err;
    }
    if (error.code === "P2002") {
      const err = new Error("A product with this SKU already exists.");
      err.status = 409;
      throw err;
    }
    if (error.code === "P2003") {
      // Check if the foreign key failure specifically targets categoryId
      const fieldName = error.meta?.field_name || "";
      // Exact matching for known metadata values only
      if (fieldName === "categoryId" || fieldName === "products_categoryId_fkey") {
        const err = new Error("Referenced category does not exist.");
        err.status = 400;
        throw err;
      }
      // For any other or unrecognized FK failure, rethrow the original error
      // so the centralized handler treats it as an unexpected server error
      throw error;
    }
    throw error;
  }
}

/**
 * Updates product active status.
 * @param {string} id - Product UUID
 * @param {boolean} isActive - New active status
 * @returns {Promise<Object>} - Updated product status
 */
export async function updateProductStatus(id, isActive) {
  try {
    const product = await prisma.product.update({
      where: { id },
      data: {
        isActive: Boolean(isActive),
      },
      select: {
        id: true,
        isActive: true,
        updatedAt: true,
      },
    });

    return product;
  } catch (error) {
    if (error.code === "P2025") {
      const err = new Error("Product not found.");
      err.status = 404;
      throw err;
    }
    throw error;
  }
}

/**
 * Retrieves a single product by ID (for reference).
 * @param {string} id - Product UUID
 * @returns {Promise<Object|null>} - Product or null
 */
export async function getProductById(id) {
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      category: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  return serializeProduct(product);
}