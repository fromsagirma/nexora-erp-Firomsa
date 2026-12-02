import { z } from "zod";
import {
  createPurchaseOrder,
  createPurchaseReceipt,
  getPurchaseOrderById,
  listPurchaseOrders,
  listPurchaseReceipts,
  updatePurchaseOrderStatus,
} from "../services/purchasing.service.js";

const uuidSchema = z.string().uuid("Invalid UUID format.");
const positiveDecimalString = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim())
  .refine((v) => /^\d{1,15}(\.\d{1,3})?$/.test(v) && Number(v) > 0, {
    message: "Positive decimal with up to 3 decimal places required.",
  });

const nonNegativePriceString = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim())
  .refine((v) => /^\d{1,16}(\.\d{1,2})?$/.test(v), {
    message: "Non-negative decimal with up to 2 decimal places required.",
  });

const listOrdersQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(10),
  search: z.string().trim().optional(),
  status: z
    .enum(["DRAFT", "ORDERED", "PARTIALLY_RECEIVED", "FULLY_RECEIVED", "CANCELLED"])
    .optional(),
  supplierId: z.string().uuid().optional(),
  sort: z.string().trim().optional().default("orderDate DESC"),
});

const createOrderSchema = z.object({
  supplierId: z.string().uuid("Valid supplierId is required."),
  status: z.enum(["DRAFT", "ORDERED"]).optional().default("ORDERED"),
  items: z
    .array(
      z.object({
        productId: z.string().uuid("Valid productId is required."),
        quantityOrdered: positiveDecimalString,
        unitCost: nonNegativePriceString,
      })
    )
    .min(1, "At least one purchase order item is required."),
});

const updateStatusSchema = z.object({
  status: z.enum(["ORDERED", "CANCELLED"]),
});

const createReceiptSchema = z.object({
  purchaseOrderId: z.string().uuid("Valid purchaseOrderId is required."),
  warehouseId: z.string().uuid("Valid warehouseId is required."),
  notes: z.string().trim().max(500).optional(),
  items: z
    .array(
      z.object({
        purchaseOrderItemId: z.string().uuid("Valid purchaseOrderItemId is required."),
        quantityReceived: positiveDecimalString,
      })
    )
    .min(1, "At least one receipt line item is required."),
});

export async function listPurchaseOrdersController(req, res, next) {
  try {
    const parsed = listOrdersQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid purchase order query parameters.",
        errors: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      });
    }
    const data = await listPurchaseOrders(parsed.data);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function getPurchaseOrderController(req, res, next) {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      return res.status(400).json({ success: false, message: "Invalid purchase order ID." });
    }
    const data = await getPurchaseOrderById(idCheck.data);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function createPurchaseOrderController(req, res, next) {
  try {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid purchase order payload.",
        errors: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      });
    }
    const data = await createPurchaseOrder(parsed.data, req.user.id);
    return res.status(201).json({
      success: true,
      message: "Purchase order created successfully.",
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updatePurchaseOrderStatusController(req, res, next) {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      return res.status(400).json({ success: false, message: "Invalid purchase order ID." });
    }
    const parsed = updateStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid status payload.",
        errors: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      });
    }
    const data = await updatePurchaseOrderStatus(idCheck.data, parsed.data.status, req.user.id);
    return res.status(200).json({
      success: true,
      message: "Purchase order status updated.",
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listPurchaseReceiptsController(req, res, next) {
  try {
    const page = req.query.page ?? 1;
    const limit = req.query.limit ?? 10;
    const purchaseOrderId = req.query.purchaseOrderId;
    const data = await listPurchaseReceipts({ page, limit, purchaseOrderId });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function createPurchaseReceiptController(req, res, next) {
  try {
    const parsed = createReceiptSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid purchase receipt payload.",
        errors: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      });
    }
    const idempotencyKey = req.get("X-Idempotency-Key")?.trim() || null;
    const data = await createPurchaseReceipt({
      ...parsed.data,
      actorId: req.user.id,
      idempotencyKey,
    });
    return res.status(201).json({
      success: true,
      message: "Purchase receipt recorded successfully.",
      data,
    });
  } catch (error) {
    return next(error);
  }
}
