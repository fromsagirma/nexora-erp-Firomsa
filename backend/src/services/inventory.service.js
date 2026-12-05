import { Prisma } from "@prisma/client";
import { createHash, randomUUID } from "crypto";

// Prisma client is now injected via setPrismaClient() for testing
let prisma = null;

/**
 * Set the Prisma client instance (for testing).
 * @param {PrismaClient} client - Prisma client instance
 */
export function setPrismaClient(client) {
  console.log("DEBUG: setPrismaClient called with:", client ? "client instance" : "null");
  prisma = client;
}

/**
 * Get the Prisma client instance.
 * @returns {PrismaClient} Prisma client
 */
export function getPrisma() {
  if (!prisma) {
    throw new Error("Prisma client not initialized. Call setPrismaClient() first.");
  }
  return prisma;
}

const Decimal = Prisma.Decimal;

/**
 * Formats a Decimal to string with exactly 3 decimal places for API responses.
 * @param {Decimal|string|number} value - Decimal value
 * @returns {string} Formatted string with 3 decimal places
 */
function formatDecimal3(value) {
  const dec = value instanceof Decimal ? value : new Decimal(value);
  return dec.toFixed(3);
}

const LEASE_DURATION_MS = 5 * 60 * 1000; // 5 minutes
const LEASE_DURATION_MINUTES = 5;
const MAX_TRANSACTION_RETRIES = 3;
const MAX_CLAIM_RETRIES = 3;
const INITIAL_RETRY_DELAY_MS = 50;

/**
 * Transaction retry wrapper for Prisma transient errors.
 * Retries ONLY on P2034 (serialization failure / deadlock).
 * Does NOT retry on validation errors, insufficient stock, authorization failures, or P2025.
 */
async function withTransactionRetry(fn, options = {}) {
  const { maxWait = 5000, timeout = 10000 } = options;
  const client = getPrisma();

  for (let attempt = 0; attempt <= MAX_TRANSACTION_RETRIES; attempt++) {
    try {
      return await client.$transaction(fn, { maxWait, timeout });
    } catch (error) {
      // Only retry on P2034 serialization failure (deadlock/conflict)
      const isRetryable = error.code === "P2034";

      if (!isRetryable || attempt >= MAX_TRANSACTION_RETRIES) {
        throw error;
      }

      // Exponential backoff with jitter
      const delay = INITIAL_RETRY_DELAY_MS * Math.pow(2, attempt) + Math.random() * 50;
      await new Promise(r => setTimeout(r, delay));
    }
  }

  // Should not reach here, but TypeScript needs it
  throw new Error("Max transaction retries exceeded");
}

/**
 * Mark idempotency key as FAILED after business transaction rollback.
 * Uses global prisma client (outside rolled-back transaction).
 * Atomically checks ownership before marking FAILED.
 */
async function markIdempotencyKeyFailed({
  actorId,
  operation,
  idempotencyKey,
  ownerToken,
  responseCode,
}) {
  try {
    const client = getPrisma();
    const result = await client.idempotencyKey.updateMany({
      where: {
        actorId,
        operation,
        key: idempotencyKey,
        ownerToken,
        status: "PROCESSING",
      },
      data: {
        status: "FAILED",
        responseCode,
        responseBody: null,
        ownerToken: null,
        leaseExpiresAt: null,
      },
    });

    if (result.count === 0) {
      // Ownership lost or status changed - another request took over
      // This is expected in high-concurrency scenarios
    }
  } catch (e) {
    // Log but don't mask original error
    console.error("Failed to mark idempotency key FAILED:", e);
  }
}

/**
 * Get current database time using clock_timestamp() for lease checks.
 * Returns a Date object.
 */
async function getDbTime(tx) {
  const result = await tx.$queryRaw`SELECT clock_timestamp() as now`;
  return result[0]?.now ?? new Date();
}

/**
 * Validates and normalizes sort parameters for stock movements.
 * @param {string} sort - Sort string like "createdAt DESC"
 * @returns {Array} Prisma orderBy array
 * @throws {Error} - With status 400 for invalid sort field or direction
 */

/**
 * Validates and normalizes sort parameters for stock balances.
 * @param {string} sort - Sort string like "productName ASC"
 * @returns {Array} Prisma orderBy array
 * @throws {Error} - With status 400 for invalid sort field or direction
 */
function buildBalanceOrderBy(sort = "productName ASC") {
  const allowedFields = [
    "productName",
    "warehouseName",
    "onHand",
    "reserved",
    "createdAt",
    "updatedAt",
  ];

  const allowedDirections = ["asc", "desc"];
  const parts = String(sort).trim().split(/\s+/);

  if (parts.length > 2) {
    const error = new Error("Malformed sort expression.");
    error.status = 400;
    throw error;
  }

  const field = parts[0] || "productName";
  const direction = (parts[1] || "ASC").toLowerCase();

  if (!allowedFields.includes(field)) {
    const error = new Error(`Unsupported sort field: ${field}.`);
    error.status = 400;
    throw error;
  }

  if (!allowedDirections.includes(direction)) {
    const error = new Error("Sort direction must be ASC or DESC.");
    error.status = 400;
    throw error;
  }

  const orderMap = {
    productName: { product: { name: direction } },
    warehouseName: { warehouse: { name: direction } },
    onHand: { onHand: direction },
    reserved: { reserved: direction },
    createdAt: { createdAt: direction },
    updatedAt: { updatedAt: direction },
  };

  return [orderMap[field], { id: "asc" }];
}

function buildMovementOrderBy(sort = "createdAt DESC") {
  const allowedFields = [
    "createdAt",
    "type",
    "quantity",
    "productName",
    "warehouseName",
    "actorName",
  ];

  const allowedDirections = ["asc", "desc"];
  const parts = String(sort).trim().split(/\s+/);

  if (parts.length > 2) {
    const error = new Error("Malformed sort expression.");
    error.status = 400;
    throw error;
  }

  const field = parts[0] || "createdAt";
  const direction = (parts[1] || "DESC").toLowerCase();

  if (!allowedFields.includes(field)) {
    const error = new Error(`Unsupported sort field: ${field}.`);
    error.status = 400;
    throw error;
  }

  if (!allowedDirections.includes(direction)) {
    const error = new Error("Sort direction must be ASC or DESC.");
    error.status = 400;
    throw error;
  }

  const orderMap = {
    createdAt: { createdAt: direction },
    type: { type: direction },
    quantity: { quantity: direction },
    productName: { product: { name: direction } },
    warehouseName: { warehouse: { name: direction } },
    actorName: { actor: { fullName: direction } },
  };

  return [orderMap[field], { id: "asc" }];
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
 * Validates a date string (ISO 8601).
 * @param {string} value - Date string
 * @returns {Date|null} - Parsed Date or null if not provided
 * @throws {Error} - With status 400 if invalid format
 */
function parseDateQueryParam(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const date = new Date(value);
  if (isNaN(date.getTime())) {
    const error = new Error("Invalid date format. Use ISO 8601 (e.g., 2026-11-29).");
    error.status = 400;
    throw error;
  }
  return date;
}

/**
 * Validates and parses a Decimal quantity string for StockBalance operations.
 * Enforces Decimal(18,3): max 15 integer digits, max 3 fractional digits, positive.
 * @param {string|number} value - Decimal string or number
 * @returns {Decimal} Validated Decimal instance
 * @throws {Error} - With status 400 if invalid
 */
export function validateAndParseDecimalQuantity(value) {
  if (value === undefined || value === null || value === "") {
    const error = new Error("Quantity is required.");
    error.status = 400;
    throw error;
  }

  const strValue = String(value).trim();

  if (strValue === "") {
    const error = new Error("Quantity cannot be an empty string.");
    error.status = 400;
    throw error;
  }

  // Regex: 1-15 integer digits, optional decimal point with 1-3 fractional digits
  const decimalRegex = /^\d{1,15}(\.\d{1,3})?$/;
  if (!decimalRegex.test(strValue)) {
    const error = new Error("Quantity must be a positive decimal with at most 15 integer digits and at most 3 decimal places.");
    error.status = 400;
    throw error;
  }

  const dec = new Decimal(strValue);

  if (dec.isZero() || dec.isNegative()) {
    const error = new Error("Quantity must be positive.");
    error.status = 400;
    throw error;
  }

  if (dec.decimalPlaces() > 3) {
    const error = new Error("Quantity cannot have more than 3 decimal places.");
    error.status = 400;
    throw error;
  }

  return dec;
}

/**
 * Serializes a StockBalance with computed available field.
 * @param {Object} balance - StockBalance from Prisma with product and warehouse relations
 * @returns {Object} Serialized balance with string Decimals formatted to 3 decimal places
 */
function serializeBalance(balance) {
  if (!balance) return null;

  const onHand = balance.onHand instanceof Decimal ? balance.onHand : new Decimal(balance.onHand);
  const reserved = balance.reserved instanceof Decimal ? balance.reserved : new Decimal(balance.reserved);
  const available = onHand.minus(reserved);

  return {
    id: balance.id,
    productId: balance.productId,
    productName: balance.product?.name ?? null,
    productSku: balance.product?.sku ?? null,
    warehouseId: balance.warehouseId,
    warehouseName: balance.warehouse?.name ?? null,
    onHand: formatDecimal3(onHand),
    reserved: formatDecimal3(reserved),
    available: formatDecimal3(available),
    createdAt: balance.createdAt,
    updatedAt: balance.updatedAt,
  };
}

/**
 * Serializes a list of StockBalances.
 * @param {Array} balances - Array of balances from Prisma
 * @returns {Array} Serialized balances
 */
function serializeBalances(balances) {
  return balances.map(serializeBalance);
}

/**
 * Serializes a StockMovement.
 * @param {Object} movement - StockMovement from Prisma with relations
 * @returns {Object} Serialized movement with string Decimal formatted to 3 decimal places
 */
function serializeMovement(movement) {
  if (!movement) return null;

  const quantity = movement.quantity instanceof Decimal ? movement.quantity : new Decimal(movement.quantity);

  return {
    id: movement.id,
    productId: movement.productId,
    productName: movement.product?.name ?? null,
    productSku: movement.product?.sku ?? null,
    warehouseId: movement.warehouseId,
    warehouseName: movement.warehouse?.name ?? null,
    actorId: movement.actorId ?? null,
    actorName: movement.actor?.fullName ?? null,
    type: movement.type,
    quantity: formatDecimal3(quantity),
    sourceType: movement.sourceType ?? null,
    sourceId: movement.sourceId ?? null,
    notes: movement.notes ?? null,
    createdAt: movement.createdAt,
  };
}

/**
 * Serializes a list of StockMovements.
 * @param {Array} movements - Array of movements from Prisma
 * @returns {Array} Serialized movements
 */
function serializeMovements(movements) {
  return movements.map(serializeMovement);
}

/**
 * Computes SHA-256 hash of canonicalized request payload.
 * @param {Object} payload - Validated request payload
 * @returns {string} SHA-256 hex string (64 chars)
 */
/**
 * Recursively creates a deterministic representation of a payload.
 * - Sorts object keys.
 * - Preserves array order.
 * - Removes undefined and null object properties.
 */
function canonicalize(value) {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }

  if (value !== null && typeof value === "object") {
    const result = {};

    for (const key of Object.keys(value).sort()) {
      const item = value[key];

      if (item !== undefined && item !== null) {
        result[key] = canonicalize(item);
      }
    }

    return result;
  }

  return value;
}
export function computeRequestHash(payload) {
  // Canonicalize: sort keys, remove undefined/null, stable stringify
   const canonical = JSON.stringify(canonicalize(payload));
  return createHash("sha256").update(canonical).digest("hex");
}

/**
 * Locks a StockBalance row for update, creating it if it doesn't exist.
 * Uses atomic INSERT ON CONFLICT DO NOTHING pattern to avoid aborted transactions.
 * @param {Prisma.TransactionClient} tx - Prisma transaction client
 * @param {string} productId - Product UUID
 * @param {string} warehouseId - Warehouse UUID
 * @returns {Promise<Object>} Locked balance with onHand and reserved as Decimal
 */
export async function lockBalance(tx, productId, warehouseId) {
  // 1. Attempt to lock existing row
  const balances = await tx.$queryRaw`
    SELECT id, "onHand", reserved
    FROM stock_balances
    WHERE "productId" = ${productId} AND "warehouseId" = ${warehouseId}
    FOR UPDATE
  `;

  if (balances.length > 0) {
    const balance = balances[0];
    return {
      id: balance.id,
      onHand: balance.onHand instanceof Decimal ? balance.onHand : new Decimal(balance.onHand),
      reserved: balance.reserved instanceof Decimal ? balance.reserved : new Decimal(balance.reserved),
    };
  }

  // 2. Row doesn't exist - use atomic INSERT ON CONFLICT DO NOTHING
  // This avoids P2002 errors that would abort the transaction
  await tx.$executeRaw`
    INSERT INTO "stock_balances" ("id", "productId", "warehouseId", "onHand", "reserved", "createdAt", "updatedAt")
    VALUES (gen_random_uuid(), ${productId}, ${warehouseId}, 0, 0, NOW(), NOW())
    ON CONFLICT ("productId", "warehouseId") DO NOTHING
  `;

  // 3. Lock the row (either newly created or existing)
  const lockedBalances = await tx.$queryRaw`
    SELECT id, "onHand", reserved
    FROM stock_balances
    WHERE "productId" = ${productId} AND "warehouseId" = ${warehouseId}
    FOR UPDATE
  `;

  if (lockedBalances.length === 0) {
    // Should never happen - race condition would be extremely unlikely
    const err = new Error("Failed to acquire lock on stock balance after creation attempt.");
    err.status = 500;
    throw err;
  }

  const balance = lockedBalances[0];
  return {
    id: balance.id,
    onHand: balance.onHand instanceof Decimal ? balance.onHand : new Decimal(balance.onHand),
    reserved: balance.reserved instanceof Decimal ? balance.reserved : new Decimal(balance.reserved),
  };
}

/**
 * Verifies sufficient available stock (onHand - reserved >= quantity).
 * @param {Object} balance - Balance with onHand and reserved as Decimal
 * @param {Decimal} quantity - Required quantity
 * @throws {Error} - With status 400 if insufficient
 */
function verifyAvailable(balance, quantity) {
  const available = balance.onHand.minus(balance.reserved);
  if (available.lessThan(quantity)) {
    const err = new Error("Insufficient available stock.");
    err.status = 400;
    throw err;
  }
}

/**
 * Verifies sufficient reserved stock (reserved >= quantity).
 * @param {Object} balance - Balance with reserved as Decimal
 * @param {Decimal} quantity - Required quantity
 * @throws {Error} - With status 400 if insufficient
 */
function verifyReserved(balance, quantity) {
  if (balance.reserved.lessThan(quantity)) {
    const err = new Error("Insufficient reserved stock.");
    err.status = 400;
    throw err;
  }
}

/**
 * Lists stock balances with pagination, filtering, and sorting.
 * @param {Object} params - Query parameters
 * @returns {Promise<Object>} - Paged balance list with computed available
 */
export async function listBalances({
  page = 1,
  limit = 10,
  search,
  productId,
  warehouseId,
  isActive,
  sort = "productName ASC",
} = {}) {
  const { page: pageNum, limit: limitNum } = validatePagination(page, limit);

  const where = {};

  // Search across product name, SKU, and warehouse name
  if (search) {
    const trimmedSearch = search.trim();
    where.OR = [
      { product: { name: { contains: trimmedSearch, mode: "insensitive" } } },
      { product: { sku: { contains: trimmedSearch, mode: "insensitive" } } },
      { warehouse: { name: { contains: trimmedSearch, mode: "insensitive" } } },
    ];
  }

  // Filter by specific product
  if (productId) {
    where.productId = productId;
  }

  // Filter by specific warehouse
  if (warehouseId) {
    where.warehouseId = warehouseId;
  }

  // Filter by active status (both product and warehouse must be active)
  if (isActive !== undefined && isActive !== null && isActive !== "") {
  const isActiveBool = parseBooleanQueryParam(isActive);

  if (isActiveBool === null) {
    const error = new Error("isActive must be true or false.");
    error.status = 400;
    throw error;
  }

  const activeConditions = isActiveBool
    ? [
        { product: { isActive: true } },
        { warehouse: { isActive: true } },
      ]
    : [
        { product: { isActive: false } },
        { warehouse: { isActive: false } },
      ];

  where.AND = [
    ...(where.AND || []),
    { OR: activeConditions },
  ];
}
  const orderBy = buildBalanceOrderBy(sort);

  const client = getPrisma();
  const [items, total] = await Promise.all([
    client.stockBalance.findMany({
      where,
      orderBy,
      skip: (pageNum - 1) * limitNum,
      take: limitNum,
      include: {
        product: { select: { id: true, name: true, sku: true, isActive: true } },
        warehouse: { select: { id: true, name: true, isActive: true } },
      },
    }),
    client.stockBalance.count({ where }),
  ]);

  const pages = Math.ceil(total / limitNum);

  return {
    items: serializeBalances(items),
    total,
    page: pageNum,
    pages,
    limit: limitNum,
  };
}

/**
 * Lists stock movements with pagination, filtering, and sorting.
 * @param {Object} params - Query parameters
 * @returns {Promise<Object>} - Paged movement list
 */
export async function listMovements({
  page = 1,
  limit = 10,
  productId,
  warehouseId,
  type,
  dateFrom,
  dateTo,
  sort = "createdAt DESC",
} = {}) {
  const { page: pageNum, limit: limitNum } = validatePagination(page, limit);

  const where = {};

  if (productId) {
    where.productId = productId;
  }

  if (warehouseId) {
    where.warehouseId = warehouseId;
  }

  if (type) {
    const validTypes = [
      "RECEIPT",
      "SHIPMENT",
      "ADJUSTMENT_IN",
      "ADJUSTMENT_OUT",
      "TRANSFER_IN",
      "TRANSFER_OUT",
      "RESERVATION",
      "RESERVATION_RELEASE",
    ];
    if (!validTypes.includes(type)) {
      const error = new Error(`Invalid movement type. Allowed: ${validTypes.join(", ")}`);
      error.status = 400;
      throw error;
    }
    where.type = type;
  }

  if (dateFrom || dateTo) {
    where.createdAt = {};
    if (dateFrom) {
      const from = parseDateQueryParam(dateFrom);
      where.createdAt.gte = from;
    }
    if (dateTo) {
      const to = parseDateQueryParam(dateTo);
      // Include entire day by setting to end of day
      to.setHours(23, 59, 59, 999);
      where.createdAt.lte = to;
    }
  }

  const orderBy = buildMovementOrderBy(sort);

  const client = getPrisma();
  const [items, total] = await Promise.all([
    client.stockMovement.findMany({
      where,
      orderBy,
      skip: (pageNum - 1) * limitNum,
      take: limitNum,
      include: {
        product: { select: { id: true, name: true, sku: true } },
        warehouse: { select: { id: true, name: true } },
        actor: { select: { id: true, fullName: true } },
      },
    }),
    client.stockMovement.count({ where }),
  ]);

  const pages = Math.ceil(total / limitNum);

  return {
    items: serializeMovements(items),
    total,
    page: pageNum,
    pages,
    limit: limitNum,
  };
}

/**
 * Phase 1: Create or claim an idempotency key with ownership lease.
 * Returns { cached: true, keyRecord } if COMPLETED with matching hash,
 * { cached: false, ownerToken } if new PROCESSING record created,
 * throws 409 for conflicts.
 * @param {Object} params - { actorId, operation, idempotencyKey, requestHash }
 * @returns {Promise<Object>} { cached: boolean, keyRecord?, ownerToken? }
 */

export async function claimIdempotencyKey({
  actorId,
  operation,
  idempotencyKey,
  requestHash,
}, attempt = 0) {
  const client = getPrisma();

  const ownerToken = randomUUID();

  // Read current database time, not application-server time.
  const dbTimeResult = await client.$queryRaw`
    SELECT clock_timestamp() AS now
  `;

  const dbNow = dbTimeResult[0].now;
  const leaseExpiresAt = new Date(
    dbNow.getTime() + LEASE_DURATION_MS
  );

  const uniqueWhere = {
    actorId_operation_key: {
      actorId,
      operation,
      key: idempotencyKey,
    },
  };

  const existing = await client.idempotencyKey.findUnique({
    where: uniqueWhere,
  });

  if (existing) {
    // CASE 1: Already completed.
    if (existing.status === "COMPLETED") {
      if (
        existing.requestHash === null ||
        existing.requestHash === undefined ||
        existing.requestHash === requestHash
      ) {
        return {
          cached: true,
          keyRecord: existing,
        };
      }

      const error = new Error(
        "Idempotency key reused with different request payload."
      );

      error.status = 409;
      error.code = "IDEMPOTENCY_PAYLOAD_MISMATCH";

      throw error;
    }

    // CASE 2: Currently processing.
    if (existing.status === "PROCESSING") {
      const leaseExpired =
        existing.leaseExpiresAt !== null &&
        existing.leaseExpiresAt !== undefined &&
        existing.leaseExpiresAt <= dbNow;

      if (!leaseExpired) {
        const error = new Error(
          "Request with this idempotency key is already being processed."
        );

        error.status = 409;
        error.code = "IDEMPOTENCY_CONFLICT";

        throw error;
      }

      // Atomic compare-and-set:
      // Only the request that still sees the original owner and
      // expired lease can take ownership.
      const updated = await client.idempotencyKey.updateMany({
        where: {
          id: existing.id,
          status: "PROCESSING",
          ownerToken: existing.ownerToken,
          leaseExpiresAt: {
            lte: dbNow,
          },
        },
        data: {
          ownerToken,
          leaseExpiresAt,
          requestHash,
        },
      });

      if (updated.count === 1) {
        return {
          cached: false,
          ownerToken,
        };
      }

      // Another request won the ownership race.
      const error = new Error(
        "Idempotency key ownership was claimed by another request."
      );

      error.status = 409;
      error.code = "IDEMPOTENCY_CONFLICT";

      throw error;
    }

    // CASE 3: Previously failed operation.
    if (existing.status === "FAILED") {
      const updated = await client.idempotencyKey.updateMany({
        where: {
          id: existing.id,
          status: "FAILED",
          ownerToken: existing.ownerToken,
        },
        data: {
          status: "PROCESSING",
          ownerToken,
          leaseExpiresAt,
          requestHash,
          responseCode: null,
          responseBody: null,
        },
      });

      if (updated.count === 1) {
        return {
          cached: false,
          ownerToken,
        };
      }

      // Another request changed the record first.
      const error = new Error(
        "Idempotency key was claimed by another request."
      );

      error.status = 409;
      error.code = "IDEMPOTENCY_CONFLICT";

      throw error;
    }
  }

  // CASE 4: No existing record.
  try {
    const created = await client.idempotencyKey.create({
      data: {
        key: idempotencyKey,
        actorId,
        operation,
        requestHash,
        status: "PROCESSING",
        ownerToken,
        leaseExpiresAt,
      },
    });

    return {
      cached: false,
      ownerToken: created.ownerToken,
    };
  } catch (error) {
    if (error.code === "P2002") {
      if (attempt >= MAX_CLAIM_RETRIES) {
        const conflictError = new Error(
          "Unable to claim idempotency key due to concurrent conflict. Please retry."
        );
        conflictError.status = 409;
        conflictError.code = "IDEMPOTENCY_CONFLICT";
        throw conflictError;
      }

      // Another request created the same key concurrently.
      // Re-read and process the existing record with a bounded retry depth.
      return claimIdempotencyKey(
        {
          actorId,
          operation,
          idempotencyKey,
          requestHash,
        },
        attempt + 1
      );
    }

    throw error;
  }
}


/**
 * Phase 2: Complete or fail the idempotency key within the business transaction.
 * Must be called with the same ownerToken acquired in Phase 1.
 * @param {Prisma.TransactionClient} tx - Transaction client
 * @param {Object} params - { actorId, operation, idempotencyKey, ownerToken, status, responseCode, responseBody }
 */
export async function completeIdempotencyKey(tx, {
  actorId,
  operation,
  idempotencyKey,
  ownerToken,
  status, // "COMPLETED" or "FAILED"
  responseCode,
  responseBody,
}) {
  // Verify ownership before completing
  const keyRecord = await tx.idempotencyKey.findUnique({
    where: {
      actorId_operation_key: { actorId, operation, key: idempotencyKey },
    },
  });

  if (!keyRecord) {
    // Should not happen - key was created in Phase 1
    const err = new Error("Idempotency key not found during completion.");
    err.status = 500;
    throw err;
  }

  // Verify ownership - prevents stale/completed requests from overwriting
  if (keyRecord.ownerToken !== ownerToken) {
    const err = new Error("Idempotency key ownership lost - another request took over.");
    err.status = 409;
    err.code = "IDEMPOTENCY_OWNERSHIP_LOST";
    throw err;
  }

  // Verify lease hasn't expired using database clock_timestamp()
  const dbNow = await getDbTime(tx);
  if (keyRecord.leaseExpiresAt && keyRecord.leaseExpiresAt < dbNow) {
    const err = new Error("Idempotency key lease expired during transaction.");
    err.status = 409;
    err.code = "IDEMPOTENCY_LEASE_EXPIRED";
    throw err;
  }

  await tx.idempotencyKey.update({
    where: { id: keyRecord.id },
    data: {
      status,
      responseCode: status === "COMPLETED" ? responseCode : null,
      responseBody: status === "COMPLETED" ? responseBody : null,
      // Clear ownership on completion
      ownerToken: null,
      leaseExpiresAt: null,
    },
  });
}

async function assertActiveProduct(tx, productId, actionLabel) {
  const product = await tx.product.findUnique({
    where: { id: productId },
    select: { id: true, isActive: true },
  });

  if (!product) {
    const err = new Error("Product not found.");
    err.status = 404;
    throw err;
  }

  if (!product.isActive) {
    const err = new Error(`Product is inactive and cannot be ${actionLabel}.`);
    err.status = 400;
    err.code = "INACTIVE_PRODUCT";
    throw err;
  }
}

async function assertActiveWarehouse(tx, warehouseId, label, actionLabel) {
  const warehouse = await tx.warehouse.findUnique({
    where: { id: warehouseId },
    select: { id: true, isActive: true },
  });

  if (!warehouse) {
    const err = new Error(`${label} not found.`);
    err.status = 404;
    throw err;
  }

  if (!warehouse.isActive) {
    const err = new Error(`${label} is inactive and cannot be ${actionLabel}.`);
    err.status = 400;
    err.code = "INACTIVE_WAREHOUSE";
    throw err;
  }
}

/**
 * Creates a manual stock adjustment (ADJUSTMENT_IN or ADJUSTMENT_OUT).
 * Runs inside a Prisma transaction with row locking and idempotency check.
 * @param {Object} params - Adjustment parameters
 * @returns {Promise<Object>} - Created movement with updated balance
 */
export async function createAdjustment({
  productId,
  warehouseId,
  quantity,
  type,
  notes,
  actorId,
  idempotencyKey,
  requestHash,
}) {
  // Validate movement type
  if (type !== "ADJUSTMENT_IN" && type !== "ADJUSTMENT_OUT") {
    const error = new Error("Invalid adjustment type. Must be ADJUSTMENT_IN or ADJUSTMENT_OUT.");
    error.status = 400;
    throw error;
  }

  const parsedQuantity = validateAndParseDecimalQuantity(quantity);

  // PHASE 1: Claim idempotency key OUTSIDE the transaction retry loop
  // This ensures ownerToken is stable across business transaction retries
  const { cached, ownerToken, keyRecord } = await claimIdempotencyKey({
    actorId,
    operation: "STOCK_ADJUSTMENT",
    idempotencyKey,
    requestHash,
  });

  if (cached) {
    // Return cached response immediately
    // responseBody is already a JavaScript object (Prisma JSON field)
    return {
      movement: keyRecord.responseBody.movement,
      balance: keyRecord.responseBody.balance,
      _cached: true,
      _keyRecord: keyRecord,
    };
  }

  // PHASE 2: Execute business transaction with P2034 retry only
  let result;
  try {
    result = await withTransactionRetry(async (tx) => {
      // Verify ownership before any business writes
      const ownershipCheck = await tx.idempotencyKey.findUnique({
        where: {
          actorId_operation_key: { actorId, operation: "STOCK_ADJUSTMENT", key: idempotencyKey },
        },
        select: { ownerToken: true, leaseExpiresAt: true, status: true },
      });

      if (!ownershipCheck || ownershipCheck.ownerToken !== ownerToken || ownershipCheck.status !== "PROCESSING") {
        const err = new Error("Idempotency key ownership lost before business transaction.");
        err.status = 409;
        err.code = "IDEMPOTENCY_OWNERSHIP_LOST";
        throw err;
      }

      // Check lease hasn't expired using database clock_timestamp()
      const dbNow = await getDbTime(tx);
      if (ownershipCheck.leaseExpiresAt && ownershipCheck.leaseExpiresAt < dbNow) {
        const err = new Error("Idempotency key lease expired before business transaction.");
        err.status = 409;
        err.code = "IDEMPOTENCY_LEASE_EXPIRED";
        throw err;
      }

      // Validate product and warehouse exist and are active within transaction
      await assertActiveProduct(tx, productId, "adjusted");
      await assertActiveWarehouse(tx, warehouseId, "Warehouse", "adjusted");

      // 2. Lock or create balance
      const balance = await lockBalance(tx, productId, warehouseId);

      // 3. Verify invariants
      if (type === "ADJUSTMENT_OUT") {
        verifyAvailable(balance, parsedQuantity);
      }

      // 4. Update balance
      const newOnHand = type === "ADJUSTMENT_IN"
        ? balance.onHand.plus(parsedQuantity)
        : balance.onHand.minus(parsedQuantity);

      const updatedBalance = await tx.stockBalance.update({
        where: { id: balance.id },
        data: { onHand: newOnHand },
        select: { id: true, onHand: true, reserved: true, productId: true, warehouseId: true },
      });

      // 5. Create StockAdjustment record + movement record (satisfies single-FK CHECK constraint)
      const signedDelta = type === "ADJUSTMENT_IN" ? parsedQuantity : parsedQuantity.neg();
      const adjustmentRecord = await tx.stockAdjustment.create({
        data: {
          productId,
          warehouseId,
          requestedById: actorId,
          approvedById: actorId,
          quantityDelta: signedDelta,
          reason: notes ?? type,
          status: "APPROVED",
        },
        select: { id: true },
      });

      const movement = await tx.stockMovement.create({
        data: {
          productId,
          warehouseId,
          actorId,
          type,
          quantity: parsedQuantity,
          sourceType: "STOCK_ADJUSTMENT",
          sourceId: adjustmentRecord.id,
          stockAdjustmentId: adjustmentRecord.id,
          notes: notes ?? null,
        },
        select: {
          id: true,
          productId: true,
          warehouseId: true,
          actorId: true,
          type: true,
          quantity: true,
          sourceType: true,
          sourceId: true,
          notes: true,
          createdAt: true,
        },
      });

      // Load relations for serialization
      const movementWithRelations = await tx.stockMovement.findUnique({
        where: { id: movement.id },
        include: { product: true, warehouse: true, actor: true },
      });

      const balanceWithRelations = await tx.stockBalance.findUnique({
        where: { id: updatedBalance.id },
        include: { product: true, warehouse: true },
      });

      // 6. Prepare serialized response
      const serializedResponse = {
        movement: serializeMovement(movementWithRelations),
        balance: serializeBalance(balanceWithRelations),
      };

      // 7. Complete idempotency key with response (verifies ownership again)
      await completeIdempotencyKey(tx, {
        actorId,
        operation: "STOCK_ADJUSTMENT",
        idempotencyKey,
        ownerToken,
        status: "COMPLETED",
        responseCode: 201,
        responseBody: serializedResponse,
      });

      return { ...serializedResponse, _cached: false };
    }, {
      maxWait: 5000,
      timeout: 10000,
    });
  } catch (error) {
    // Transaction failed (retry exhausted) - mark idempotency key FAILED outside rolled-back transaction
    await markIdempotencyKeyFailed({
      actorId,
      operation: "STOCK_ADJUSTMENT",
      idempotencyKey,
      ownerToken,
      responseCode: error.status || 500,
    });
    throw error;
  }

  return result;
}

/**
 * Creates an inter-warehouse transfer (TRANSFER_OUT + TRANSFER_IN).
 * Runs inside a Prisma transaction with deterministic lock ordering to prevent deadlocks and idempotency check.
 * @param {Object} params - Transfer parameters
 * @returns {Promise<Object>} - Created movements with updated balances
 */
export async function createTransfer({
  productId,
  fromWarehouseId,
  toWarehouseId,
  quantity,
  notes,
  actorId,
  idempotencyKey,
  requestHash,
}) {
  // Validate source != destination
  if (fromWarehouseId === toWarehouseId) {
    const error = new Error("Source and destination warehouses must be different.");
    error.status = 400;
    throw error;
  }

  const parsedQuantity = validateAndParseDecimalQuantity(quantity);

  // PHASE 1: Claim idempotency key OUTSIDE the transaction retry loop
  // This ensures ownerToken is stable across business transaction retries
  const { cached, keyRecord, ownerToken } = await claimIdempotencyKey({
    actorId,
    operation: "STOCK_TRANSFER",
    idempotencyKey,
    requestHash,
  });

  if (cached) {
    // Return cached response immediately
    // responseBody is already a JavaScript object (Prisma JSON field)
    return {
      transferOut: keyRecord.responseBody.transferOut,
      transferIn: keyRecord.responseBody.transferIn,
      fromBalance: keyRecord.responseBody.fromBalance,
      toBalance: keyRecord.responseBody.toBalance,
      _cached: true,
      _keyRecord: keyRecord,
    };
  }

  // PHASE 2: Execute business transaction with P2034 retry only
  let result;
  try {
    result = await withTransactionRetry(async (tx) => {
      // Verify ownership before any business writes
      const ownershipCheck = await tx.idempotencyKey.findUnique({
        where: {
          actorId_operation_key: { actorId, operation: "STOCK_TRANSFER", key: idempotencyKey },
        },
        select: { ownerToken: true, leaseExpiresAt: true, status: true },
      });

      if (!ownershipCheck || ownershipCheck.ownerToken !== ownerToken || ownershipCheck.status !== "PROCESSING") {
        const err = new Error("Idempotency key ownership lost before business transaction.");
        err.status = 409;
        err.code = "IDEMPOTENCY_OWNERSHIP_LOST";
        throw err;
      }

      // Check lease hasn't expired using database clock_timestamp()
      const dbNow = await getDbTime(tx);
      if (ownershipCheck.leaseExpiresAt && ownershipCheck.leaseExpiresAt < dbNow) {
        const err = new Error("Idempotency key lease expired before business transaction.");
        err.status = 409;
        err.code = "IDEMPOTENCY_LEASE_EXPIRED";
        throw err;
      }

      // Validate product and both warehouses exist and are active within transaction
      await assertActiveProduct(tx, productId, "transferred");
      await assertActiveWarehouse(tx, fromWarehouseId, "Source warehouse", "transferred");
      await assertActiveWarehouse(tx, toWarehouseId, "Destination warehouse", "transferred");

      // 2. Deterministic lock ordering to prevent deadlocks
      const keyA = `${productId}-${fromWarehouseId}`;
      const keyB = `${productId}-${toWarehouseId}`;
      const [firstKey, secondKey] = [keyA, keyB].sort();

      // Lock in sorted order
      let firstBalance, secondBalance;
      if (firstKey === keyA) {
        firstBalance = await lockBalance(tx, productId, fromWarehouseId);
        secondBalance = await lockBalance(tx, productId, toWarehouseId);
      } else {
        firstBalance = await lockBalance(tx, productId, toWarehouseId);
        secondBalance = await lockBalance(tx, productId, fromWarehouseId);
      }

      // Map back to source/destination
      const balanceFrom = (firstKey === keyA) ? firstBalance : secondBalance;
      const balanceTo = (firstKey === keyA) ? secondBalance : firstBalance;

      // 3. Verify source has sufficient available stock
      verifyAvailable(balanceFrom, parsedQuantity);

      // 4. Update BOTH balances sequentially (not Promise.all for clarity in tx)
      const newOnHandFrom = balanceFrom.onHand.minus(parsedQuantity);
      const updatedBalanceFrom = await tx.stockBalance.update({
        where: { id: balanceFrom.id },
        data: { onHand: newOnHandFrom },
        select: { id: true, onHand: true, reserved: true, productId: true, warehouseId: true },
      });

      const newOnHandTo = balanceTo.onHand.plus(parsedQuantity);
      const updatedBalanceTo = await tx.stockBalance.update({
        where: { id: balanceTo.id },
        data: { onHand: newOnHandTo },
        select: { id: true, onHand: true, reserved: true, productId: true, warehouseId: true },
      });

      // 5. Create StockAdjustment reference + TWO movement records atomically (satisfies single-FK CHECK constraint)
      const transferAdjustment = await tx.stockAdjustment.create({
        data: {
          productId,
          warehouseId: fromWarehouseId,
          requestedById: actorId,
          approvedById: actorId,
          quantityDelta: new Decimal(0),
          reason: notes ?? `Inter-warehouse transfer (${fromWarehouseId} -> ${toWarehouseId})`,
          status: "APPROVED",
        },
        select: { id: true },
      });

      const movementOut = await tx.stockMovement.create({
        data: {
          productId,
          warehouseId: fromWarehouseId,
          actorId,
          type: "TRANSFER_OUT",
          quantity: parsedQuantity,
          sourceType: "STOCK_TRANSFER",
          sourceId: transferAdjustment.id,
          stockAdjustmentId: transferAdjustment.id,
          notes: notes ?? null,
        },
        select: {
          id: true,
          productId: true,
          warehouseId: true,
          actorId: true,
          type: true,
          quantity: true,
          sourceType: true,
          sourceId: true,
          notes: true,
          createdAt: true,
        },
      });

      const movementIn = await tx.stockMovement.create({
        data: {
          productId,
          warehouseId: toWarehouseId,
          actorId,
          type: "TRANSFER_IN",
          quantity: parsedQuantity,
          sourceType: "STOCK_TRANSFER",
          sourceId: transferAdjustment.id,
          stockAdjustmentId: transferAdjustment.id,
          notes: notes ?? null,
        },
        select: {
          id: true,
          productId: true,
          warehouseId: true,
          actorId: true,
          type: true,
          quantity: true,
          sourceType: true,
          sourceId: true,
          notes: true,
          createdAt: true,
        },
      });

      // Load relations for serialization
      const [movementOutWithRelations, movementInWithRelations, balanceFromWithRelations, balanceToWithRelations] = await Promise.all([
        tx.stockMovement.findUnique({ where: { id: movementOut.id }, include: { product: true, warehouse: true, actor: true } }),
        tx.stockMovement.findUnique({ where: { id: movementIn.id }, include: { product: true, warehouse: true, actor: true } }),
        tx.stockBalance.findUnique({ where: { id: updatedBalanceFrom.id }, include: { product: true, warehouse: true } }),
        tx.stockBalance.findUnique({ where: { id: updatedBalanceTo.id }, include: { product: true, warehouse: true } }),
      ]);

      // 6. Prepare serialized response
      const serializedResponse = {
        transferOut: serializeMovement(movementOutWithRelations),
        transferIn: serializeMovement(movementInWithRelations),
        fromBalance: serializeBalance(balanceFromWithRelations),
        toBalance: serializeBalance(balanceToWithRelations),
      };

      // 7. Complete idempotency key with response (verifies ownership again)
      await completeIdempotencyKey(tx, {
        actorId,
        operation: "STOCK_TRANSFER",
        idempotencyKey,
        ownerToken,
        status: "COMPLETED",
        responseCode: 201,
        responseBody: serializedResponse,
      });

      return { ...serializedResponse, _cached: false };
    }, {
      maxWait: 5000,
      timeout: 15000,
    });
  } catch (error) {
    // Transaction failed (retry exhausted) - mark idempotency key FAILED outside rolled-back transaction
    await markIdempotencyKeyFailed({
      actorId,
      operation: "STOCK_TRANSFER",
      idempotencyKey,
      ownerToken,
      responseCode: error.status || 500,
    });
    throw error;
  }

  return result;
}

function serializeAdjustmentRequest(adj) {
  return {
    id: adj.id,
    productId: adj.productId,
    product: adj.product
      ? { id: adj.product.id, sku: adj.product.sku, name: adj.product.name }
      : undefined,
    warehouseId: adj.warehouseId,
    warehouse: adj.warehouse
      ? { id: adj.warehouse.id, name: adj.warehouse.name }
      : undefined,
    requestedById: adj.requestedById,
    requestedBy: adj.requestedBy
      ? { id: adj.requestedBy.id, fullName: adj.requestedBy.fullName }
      : undefined,
    approvedById: adj.approvedById ?? null,
    approvedBy: adj.approvedBy
      ? { id: adj.approvedBy.id, fullName: adj.approvedBy.fullName }
      : null,
    quantityDelta: formatDecimal3(adj.quantityDelta),
    type: new Decimal(adj.quantityDelta).isNegative() ? "ADJUSTMENT_OUT" : "ADJUSTMENT_IN",
    quantity: formatDecimal3(new Decimal(adj.quantityDelta).abs()),
    reason: adj.reason,
    status: adj.status,
    createdAt: adj.createdAt,
    updatedAt: adj.updatedAt,
  };
}

/**
 * List formal StockAdjustment records (PENDING, APPROVED, REJECTED).
 */
export async function listAdjustmentRequests({ page = 1, limit = 10, status } = {}) {
  const client = getPrisma();
  const where = {};
  if (status) {
    where.status = status;
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    client.stockAdjustment.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        product: { select: { id: true, sku: true, name: true } },
        warehouse: { select: { id: true, name: true } },
        requestedBy: { select: { id: true, fullName: true } },
        approvedBy: { select: { id: true, fullName: true } },
      },
    }),
    client.stockAdjustment.count({ where }),
  ]);

  return {
    items: items.map(serializeAdjustmentRequest),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    limit,
  };
}

/**
 * Create a PENDING StockAdjustment request without mutating stock balances yet.
 */
export async function createAdjustmentRequest({
  productId,
  warehouseId,
  quantity,
  type,
  notes,
  actorId,
}) {
  const client = getPrisma();
  const parsedQuantity = new Decimal(quantity);
  if (parsedQuantity.isZero() || parsedQuantity.isNegative()) {
    const err = new Error("Quantity must be positive.");
    err.status = 400;
    throw err;
  }

  const [product, warehouse] = await Promise.all([
    client.product.findUnique({ where: { id: productId }, select: { id: true, isActive: true } }),
    client.warehouse.findUnique({ where: { id: warehouseId }, select: { id: true, isActive: true } }),
  ]);

  if (!product || !product.isActive) {
    const err = new Error("Product not found or inactive.");
    err.status = 404;
    throw err;
  }
  if (!warehouse || !warehouse.isActive) {
    const err = new Error("Warehouse not found or inactive.");
    err.status = 404;
    throw err;
  }

  const quantityDelta = type === "ADJUSTMENT_IN" ? parsedQuantity : parsedQuantity.neg();

  const created = await client.stockAdjustment.create({
    data: {
      productId,
      warehouseId,
      requestedById: actorId,
      quantityDelta,
      reason: notes || type,
      status: "PENDING",
    },
    include: {
      product: { select: { id: true, sku: true, name: true } },
      warehouse: { select: { id: true, name: true } },
      requestedBy: { select: { id: true, fullName: true } },
      approvedBy: { select: { id: true, fullName: true } },
    },
  });

  return serializeAdjustmentRequest(created);
}

/**
 * Approve a PENDING StockAdjustment request atomically (Manager/Admin).
 */
export async function approveAdjustmentRequest({ adjustmentId, approverId }) {
  return withTransactionRetry(async (tx) => {
    const existing = await tx.stockAdjustment.findUnique({
      where: { id: adjustmentId },
    });

    if (!existing) {
      const err = new Error("Stock adjustment request not found.");
      err.status = 404;
      throw err;
    }

    if (existing.status !== "PENDING") {
      const err = new Error(`Stock adjustment is already ${existing.status}.`);
      err.status = 409;
      throw err;
    }

    if (existing.requestedById === approverId) {
      const err = new Error("You cannot approve your own stock adjustment request.");
      err.status = 403;
      throw err;
    }

    const delta = new Decimal(existing.quantityDelta);
    const type = delta.isNegative() ? "ADJUSTMENT_OUT" : "ADJUSTMENT_IN";
    const absQty = delta.abs();

    const balance = await lockBalance(tx, existing.productId, existing.warehouseId);
    if (type === "ADJUSTMENT_OUT") {
      verifyAvailable(balance, absQty);
    }

    const newOnHand =
      type === "ADJUSTMENT_IN"
        ? balance.onHand.plus(absQty)
        : balance.onHand.minus(absQty);

    await tx.stockBalance.update({
      where: { id: balance.id },
      data: { onHand: newOnHand },
    });

    await tx.stockMovement.create({
      data: {
        productId: existing.productId,
        warehouseId: existing.warehouseId,
        actorId: approverId,
        type,
        quantity: absQty,
        sourceType: "STOCK_ADJUSTMENT",
        sourceId: existing.id,
        stockAdjustmentId: existing.id,
        notes: existing.reason,
      },
    });

    const updated = await tx.stockAdjustment.update({
      where: { id: existing.id },
      data: {
        status: "APPROVED",
        approvedById: approverId,
      },
      include: {
        product: { select: { id: true, sku: true, name: true } },
        warehouse: { select: { id: true, name: true } },
        requestedBy: { select: { id: true, fullName: true } },
        approvedBy: { select: { id: true, fullName: true } },
      },
    });

    return serializeAdjustmentRequest(updated);
  });
}

/**
 * Reject a PENDING StockAdjustment request (Manager/Admin).
 */
export async function rejectAdjustmentRequest({ adjustmentId, approverId }) {
  const client = getPrisma();
  const existing = await client.stockAdjustment.findUnique({
    where: { id: adjustmentId },
  });

  if (!existing) {
    const err = new Error("Stock adjustment request not found.");
    err.status = 404;
    throw err;
  }

  if (existing.status !== "PENDING") {
    const err = new Error(`Stock adjustment is already ${existing.status}.`);
    err.status = 409;
    throw err;
  }

  if (existing.requestedById === approverId) {
    const err = new Error("You cannot reject your own stock adjustment request.");
    err.status = 403;
    throw err;
  }

  const updated = await client.stockAdjustment.update({
    where: { id: existing.id },
    data: {
      status: "REJECTED",
      approvedById: approverId,
    },
    include: {
      product: { select: { id: true, sku: true, name: true } },
      warehouse: { select: { id: true, name: true } },
      requestedBy: { select: { id: true, fullName: true } },
      approvedBy: { select: { id: true, fullName: true } },
    },
  });

  return serializeAdjustmentRequest(updated);
}