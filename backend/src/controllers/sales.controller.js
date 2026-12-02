import { z } from "zod";
import {
  cancelSalesOrder,
  confirmSalesOrder,
  createSalesOrder,
  fulfillSalesOrder,
  getSalesOrderById,
  listSalesOrders,
  updateSalesOrder,
} from "../services/sales.service.js";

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

const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(10),
  search: z.string().trim().optional(),
  status: z.enum(["DRAFT", "CONFIRMED", "FULFILLED", "CANCELLED"]).optional(),
  customerId: z.string().uuid().optional(),
  sort: z.string().trim().optional().default("orderDate DESC"),
});

const orderBodySchema = z.object({
  customerId: z.string().uuid("Valid customerId is required."),
  items: z
    .array(
      z.object({
        productId: z.string().uuid("Valid productId is required."),
        warehouseId: z.string().uuid("Valid warehouseId is required."),
        quantity: positiveDecimalString,
        unitPrice: nonNegativePriceString,
      })
    )
    .min(1, "At least one sales order line item is required."),
});

export async function listSalesOrdersController(req, res, next) {
  try {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid sales order query parameters.",
        errors: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      });
    }
    const data = await listSalesOrders(parsed.data);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function getSalesOrderController(req, res, next) {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      return res.status(400).json({ success: false, message: "Invalid sales order ID." });
    }
    const data = await getSalesOrderById(idCheck.data);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function createSalesOrderController(req, res, next) {
  try {
    const parsed = orderBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid sales order payload.",
        errors: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      });
    }
    const data = await createSalesOrder(parsed.data, req.user.id);
    return res.status(201).json({
      success: true,
      message: "Sales order draft created successfully.",
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateSalesOrderController(req, res, next) {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      return res.status(400).json({ success: false, message: "Invalid sales order ID." });
    }
    const parsed = orderBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid sales order payload.",
        errors: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      });
    }
    const data = await updateSalesOrder(idCheck.data, parsed.data, req.user.id);
    return res.status(200).json({
      success: true,
      message: "Sales order draft updated successfully.",
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function confirmSalesOrderController(req, res, next) {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      return res.status(400).json({ success: false, message: "Invalid sales order ID." });
    }
    const data = await confirmSalesOrder(idCheck.data, req.user.id);
    return res.status(200).json({
      success: true,
      message: "Sales order confirmed and stock reserved.",
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function cancelSalesOrderController(req, res, next) {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      return res.status(400).json({ success: false, message: "Invalid sales order ID." });
    }
    const data = await cancelSalesOrder(idCheck.data, req.user.id);
    return res.status(200).json({
      success: true,
      message: "Sales order cancelled.",
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function fulfillSalesOrderController(req, res, next) {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      return res.status(400).json({ success: false, message: "Invalid sales order ID." });
    }
    const idempotencyKey = req.get("X-Idempotency-Key")?.trim() || null;
    const data = await fulfillSalesOrder(idCheck.data, req.user.id, idempotencyKey);
    return res.status(200).json({
      success: true,
      message: "Sales order fulfilled atomically.",
      data,
    });
  } catch (error) {
    return next(error);
  }
}
