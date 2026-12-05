import { z } from "zod";
import { Prisma } from "@prisma/client";
import {
  listBalances,
  listMovements,
  createAdjustment,
  createTransfer,
  listAdjustmentRequests,
  createAdjustmentRequest,
  approveAdjustmentRequest,
  rejectAdjustmentRequest,
  claimIdempotencyKey,
  computeRequestHash,
} from "../services/inventory.service.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

const Decimal = Prisma.Decimal;

/**
 * UUID v4 pattern for validation
 */
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Valid movement types for stock movements
 */
const MOVEMENT_TYPES = [
  "RECEIPT",
  "SHIPMENT",
  "ADJUSTMENT_IN",
  "ADJUSTMENT_OUT",
  "TRANSFER_IN",
  "TRANSFER_OUT",
  "RESERVATION",
  "RESERVATION_RELEASE",
];

// Query parameter validation schemas

const balancesQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(10),
  search: z.string().trim().optional(),
  productId: z.string().uuid("Product ID must be a valid UUID.").optional(),
  warehouseId: z.string().uuid("Warehouse ID must be a valid UUID.").optional(),
  isActive: z
    .union([z.literal("true"), z.literal("false"), z.boolean()])
    .optional()
    .transform((val) => {
      if (val === "true" || val === true) return true;
      if (val === "false" || val === false) return false;
      return undefined;
    }),
  sort: z
    .string()
    .trim()
    .regex(/^(productName|warehouseName|onHand|reserved|available|createdAt|updatedAt)\s+(asc|desc)$/i, {
      message: "Sort must be 'field direction' (e.g., 'productName ASC'). Allowed fields: productName, warehouseName, onHand, reserved, available, createdAt, updatedAt",
    })
    .optional()
    .default("productName ASC"),
});

const movementsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(10),
  productId: z.string().uuid("Product ID must be a valid UUID.").optional(),
  warehouseId: z.string().uuid("Warehouse ID must be a valid UUID.").optional(),
  type: z.enum(MOVEMENT_TYPES, { errorMap: () => ({ message: `Invalid movement type. Allowed: ${MOVEMENT_TYPES.join(", ")}` }) }).optional(),
  dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "dateFrom must be YYYY-MM-DD").optional(),
  dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "dateTo must be YYYY-MM-DD").optional(),
  sort: z
    .string()
    .trim()
    .regex(/^(createdAt|type|quantity|productName|warehouseName|actorName)\s+(asc|desc)$/i, {
      message: "Sort must be 'field direction' (e.g., 'createdAt DESC'). Allowed fields: createdAt, type, quantity, productName, warehouseName, actorName",
    })
    .optional()
    .default("createdAt DESC"),
});

// Request body validation schemas

const adjustmentBodySchema = z.object({
  productId: z.string().uuid("Product ID must be a valid UUID."),
  warehouseId: z.string().uuid("Warehouse ID must be a valid UUID."),
  quantity: z
    .string()
    .trim()
    .regex(/^\d{1,15}(\.\d{1,3})?$/, "Quantity must be a positive decimal with at most 15 integer digits and 3 decimal places.")
    .refine((val) => {
      const dec = new Decimal(val);
      return !dec.isZero() && !dec.isNegative() && dec.decimalPlaces() <= 3;
    }, "Quantity must be positive with max 3 decimal places."),
  type: z.enum(["ADJUSTMENT_IN", "ADJUSTMENT_OUT"], {
    errorMap: () => ({ message: "Type must be ADJUSTMENT_IN or ADJUSTMENT_OUT." }),
  }),
  notes: z.string().trim().max(500, "Notes cannot exceed 500 characters.").optional(),
});

const transferBodySchema = z.object({
  productId: z.string().uuid("Product ID must be a valid UUID."),
  fromWarehouseId: z.string().uuid("From warehouse ID must be a valid UUID."),
  toWarehouseId: z.string().uuid("To warehouse ID must be a valid UUID."),
  quantity: z
    .string()
    .trim()
    .regex(/^\d{1,15}(\.\d{1,3})?$/, "Quantity must be a positive decimal with at most 15 integer digits and 3 decimal places.")
    .refine((val) => {
      const dec = new Decimal(val);
      return !dec.isZero() && !dec.isNegative() && dec.decimalPlaces() <= 3;
    }, "Quantity must be positive with max 3 decimal places."),
  notes: z.string().trim().max(500, "Notes cannot exceed 500 characters.").optional(),
}).refine((data) => data.fromWarehouseId !== data.toWarehouseId, {
  message: "Source and destination warehouses must be different.",
  path: ["toWarehouseId"],
});

/**
 * Extracts and validates the X-Idempotency-Key header.
 * @param {Object} req - Express request object
 * @returns {string|null} - Idempotency key or null if missing
 */
function getIdempotencyKey(req) {
  const key = req.headers["x-idempotency-key"];
  if (!key || typeof key !== "string" || key.trim() === "") {
    return null;
  }
  return key.trim();
}

/**
 * GET /api/inventory/balances
 * Lists stock balances with pagination, search, filters, and sorting.
 * Accessible to Admin, Manager, Sales, Warehouse.
 */
export async function getBalancesController(req, res, next) {
  try {
    // Validate query parameters
    const validation = balancesQuerySchema.safeParse(req.query);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid query parameters.",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const { page, limit, search, productId, warehouseId, isActive, sort } = validation.data;

    const result = await listBalances({
      page,
      limit,
      search: search || undefined,
      productId: productId || undefined,
      warehouseId: warehouseId || undefined,
      isActive,
      sort,
    });

    res.status(200).json({
      success: true,
      message: "Stock balances retrieved successfully.",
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
 * GET /api/inventory/movements
 * Lists stock movements with pagination, filters, and sorting.
 * Accessible to Admin, Manager, Warehouse.
 */
export async function getMovementsController(req, res, next) {
  try {
    // Validate query parameters
    const validation = movementsQuerySchema.safeParse(req.query);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid query parameters.",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const { page, limit, productId, warehouseId, type, dateFrom, dateTo, sort } = validation.data;

    const result = await listMovements({
      page,
      limit,
      productId: productId || undefined,
      warehouseId: warehouseId || undefined,
      type,
      dateFrom,
      dateTo,
      sort,
    });

    res.status(200).json({
      success: true,
      message: "Stock movements retrieved successfully.",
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
 * POST /api/inventory/adjustments
 * Creates a manual stock adjustment (ADJUSTMENT_IN or ADJUSTMENT_OUT).
 * Requires X-Idempotency-Key header for idempotency.
 * Accessible to Admin, Manager, Warehouse.
 */
export async function createAdjustmentController(req, res, next) {
  try {
    // 1. Extract and validate idempotency key
    const idempotencyKey = getIdempotencyKey(req);
    if (!idempotencyKey) {
      return res.status(400).json({
        success: false,
        message: "X-Idempotency-Key header is required.",
        errors: [{ field: "x-idempotency-key", message: "Idempotency key header is required for adjustments." }],
      });
    }

    // 2. Validate request body
    const validation = adjustmentBodySchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid adjustment data.",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const { productId, warehouseId, quantity, type, notes } = validation.data;
    const actorId = req.user.id;
    console.log("DEBUG controller: actorId:", actorId, "req.user:", req.user);

    // 3. Compute request hash from validated payload
    const requestHash = computeRequestHash({ productId, warehouseId, quantity, type, notes });

    // 4. Execute adjustment with idempotency (handled in service transaction)
    const result = await createAdjustment({
      productId,
      warehouseId,
      quantity,
      type,
      notes,
      actorId,
      idempotencyKey,
      requestHash,
    });

    // 5. Handle cached response - return with original responseCode
    if (result._cached && result._keyRecord) {
      return res.status(result._keyRecord.responseCode).json({
        success: true,
        message: "Stock adjustment retrieved from cache.",
        data: {
          movement: result.movement,
          balance: result.balance,
        },
      });
    }

    // 6. Return the created adjustment
    res.status(201).json({
      success: true,
      message: "Stock adjustment recorded successfully.",
      data: {
        movement: result.movement,
        balance: result.balance,
      },
    });
  } catch (error) {
    // Handle idempotency conflicts
    if (error.code === "IDEMPOTENCY_CONFLICT" || error.code === "IDEMPOTENCY_PAYLOAD_MISMATCH" || error.code === "IDEMPOTENCY_OWNERSHIP_LOST" || error.code === "IDEMPOTENCY_LEASE_EXPIRED" || error.status === 409) {
      const status = error.status || 409;
      return res.status(status).json({
        success: false,
        message: error.message,
        code: error.code,
      });
    }

    // Handle Prisma errors
    if (error.code === "P2003") {
      // Foreign key violation - determine which one
      const fieldName = error.meta?.field_name || "";
      if (fieldName.includes("productId") || fieldName.includes("products")) {
        return res.status(404).json({
          success: false,
          message: "Product not found.",
        });
      }
      if (fieldName.includes("warehouseId") || fieldName.includes("warehouses")) {
        return res.status(404).json({
          success: false,
          message: "Warehouse not found.",
        });
      }
      if (fieldName.includes("actorId") || fieldName.includes("users")) {
        return res.status(404).json({
          success: false,
          message: "Actor not found.",
        });
      }
      // Idempotency key FK violation
      if (fieldName.includes("idempotency") || fieldName.includes("actorId")) {
        return res.status(409).json({
          success: false,
          message: "Idempotency key conflict.",
        });
      }
    }

    if (error.code === "P2025") {
      // Record not found - could be idempotency key or business record
      return res.status(404).json({
        success: false,
        message: "Referenced record not found.",
      });
    }

    // Handle service validation errors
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
 * POST /api/inventory/transfers
 * Creates an inter-warehouse transfer (TRANSFER_OUT + TRANSFER_IN).
 * Requires X-Idempotency-Key header for idempotency.
 * Accessible to Admin, Manager, Warehouse.
 */
export async function createTransferController(req, res, next) {
  try {
    // 1. Extract and validate idempotency key
    const idempotencyKey = getIdempotencyKey(req);
    if (!idempotencyKey) {
      return res.status(400).json({
        success: false,
        message: "X-Idempotency-Key header is required.",
        errors: [{ field: "x-idempotency-key", message: "Idempotency key header is required for transfers." }],
      });
    }

    // 2. Validate request body
    const validation = transferBodySchema.safeParse(req.body);

      if (!validation.success) {
      return res.status(400).json({
        success: false,
        message:
          validation.error.issues[0]?.message ?? "Invalid transfer data.",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const { productId, fromWarehouseId, toWarehouseId, quantity, notes } = validation.data;
    const actorId = req.user.id;

    // 3. Compute request hash from validated payload
    const requestHash = computeRequestHash({ productId, fromWarehouseId, toWarehouseId, quantity, notes });

    // 4. Execute transfer with idempotency
    const result = await createTransfer({
      productId,
      fromWarehouseId,
      toWarehouseId,
      quantity,
      notes,
      actorId,
      idempotencyKey,
      requestHash,
    });

    // 5. Handle cached response - return with original responseCode
    if (result._cached && result._keyRecord) {
      return res.status(result._keyRecord.responseCode).json({
        success: true,
        message: "Stock transfer retrieved from cache.",
        data: {
          transferOut: result.transferOut,
          transferIn: result.transferIn,
          fromBalance: result.fromBalance,
          toBalance: result.toBalance,
        },
      });
    }

    // 6. Return the created transfer
    res.status(201).json({
      success: true,
      message: "Stock transfer executed successfully.",
      data: {
        transferOut: result.transferOut,
        transferIn: result.transferIn,
        fromBalance: result.fromBalance,
        toBalance: result.toBalance,
      },
    });
  } catch (error) {
    // Handle idempotency conflicts
    if (error.code === "IDEMPOTENCY_CONFLICT" || error.code === "IDEMPOTENCY_PAYLOAD_MISMATCH" || error.code === "IDEMPOTENCY_OWNERSHIP_LOST" || error.code === "IDEMPOTENCY_LEASE_EXPIRED" || error.status === 409) {
      const status = error.status || 409;
      return res.status(status).json({
        success: false,
        message: error.message,
        code: error.code,
      });
    }

    // Handle Prisma errors
    if (error.code === "P2003") {
      const fieldName = error.meta?.field_name || "";
      if (fieldName.includes("productId") || fieldName.includes("products")) {
        return res.status(404).json({
          success: false,
          message: "Product not found.",
        });
      }
      if (fieldName.includes("warehouseId") || fieldName.includes("warehouses")) {
        return res.status(404).json({
          success: false,
          message: "Warehouse not found.",
        });
      }
      if (fieldName.includes("actorId") || fieldName.includes("users")) {
        return res.status(404).json({
          success: false,
          message: "Actor not found.",
        });
      }
      if (fieldName.includes("idempotency") || fieldName.includes("actorId")) {
        return res.status(409).json({
          success: false,
          message: "Idempotency key conflict.",
        });
      }
    }

    if (error.code === "P2025") {
      return res.status(404).json({
        success: false,
        message: "Referenced record not found.",
      });
    }

    // Handle service validation errors
    if (error.status) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
      });
    }

    return next(error);
  }
}

const adjustmentRequestsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(10),
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
});

export async function listAdjustmentRequestsController(req, res, next) {
  try {
    const parsed = adjustmentRequestsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid adjustment query parameters.",
        errors: parsed.error.issues,
      });
    }
    const data = await listAdjustmentRequests(parsed.data);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function createAdjustmentRequestController(req, res, next) {
  try {
    const parsed = adjustmentBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid stock adjustment request payload.",
        errors: parsed.error.issues,
      });
    }
    const data = await createAdjustmentRequest({
      ...parsed.data,
      actorId: req.user.id,
    });
    return res.status(201).json({
      success: true,
      message: "Stock adjustment request submitted for approval.",
      data,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    return next(error);
  }
}

export async function approveAdjustmentRequestController(req, res, next) {
  try {
    if (!uuidPattern.test(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid adjustment ID." });
    }
    const data = await approveAdjustmentRequest({
      adjustmentId: req.params.id,
      approverId: req.user.id,
    });
    return res.status(200).json({
      success: true,
      message: "Stock adjustment approved and applied.",
      data,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    return next(error);
  }
}

export async function rejectAdjustmentRequestController(req, res, next) {
  try {
    if (!uuidPattern.test(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid adjustment ID." });
    }
    const data = await rejectAdjustmentRequest({
      adjustmentId: req.params.id,
      approverId: req.user.id,
    });
    return res.status(200).json({
      success: true,
      message: "Stock adjustment rejected.",
      data,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    return next(error);
  }
}