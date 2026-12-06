import { z } from "zod";
import {
  getSupplierInvoiceById,
  listSupplierInvoices,
  recordSupplierInvoice,
  reviewSupplierInvoice,
  voidSupplierInvoice,
} from "../services/supplierInvoice.service.js";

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
  supplierId: z.string().uuid().optional(),
  purchaseOrderId: z.string().uuid().optional(),
  status: z
    .enum(["MATCHED", "DISCREPANCY", "APPROVED", "DISPUTED", "PARTIALLY_PAID", "PAID", "VOID"])
    .optional(),
  matchStatus: z
    .enum(["MATCHED", "QUANTITY_MISMATCH", "PRICE_MISMATCH", "QUANTITY_AND_PRICE_MISMATCH"])
    .optional(),
  sort: z.string().trim().optional().default("invoiceDate DESC"),
});

const recordInvoiceSchema = z.object({
  supplierId: z.string().uuid("Valid supplierId is required."),
  purchaseOrderId: z.string().uuid("Valid purchaseOrderId is required."),
  supplierInvoiceNumber: z
    .string()
    .trim()
    .min(1, "Supplier invoice number is required.")
    .max(80, "Supplier invoice number cannot exceed 80 characters."),
  invoiceDate: z.string().trim().optional(),
  dueDate: z.string().trim().optional(),
  notes: z.string().trim().max(500).optional(),
  items: z
    .array(
      z.object({
        purchaseOrderItemId: z.string().uuid("Valid purchaseOrderItemId is required."),
        quantityInvoiced: positiveDecimalString,
        unitCost: nonNegativePriceString,
      })
    )
    .min(1, "At least one invoice line item is required."),
});

const reviewSchema = z.object({
  decision: z.enum(["APPROVED", "DISPUTED"]),
  reviewNotes: z.string().trim().max(500).optional(),
});

const voidSchema = z.object({
  reason: z.string().trim().min(1, "Void reason is required.").max(500),
});

export async function listSupplierInvoicesController(req, res, next) {
  try {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid supplier invoice query parameters.",
        errors: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      });
    }
    const data = await listSupplierInvoices(parsed.data);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function getSupplierInvoiceController(req, res, next) {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      return res.status(400).json({ success: false, message: "Invalid supplier invoice ID." });
    }
    const data = await getSupplierInvoiceById(idCheck.data);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function recordSupplierInvoiceController(req, res, next) {
  try {
    const parsed = recordInvoiceSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid supplier invoice payload.",
        errors: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      });
    }
    const idempotencyKey = req.get("X-Idempotency-Key")?.trim() || null;
    const data = await recordSupplierInvoice(parsed.data, req.user.id, idempotencyKey);
    return res.status(201).json({
      success: true,
      message: `Supplier invoice ${data.internalNumber} recorded (${data.status}).`,
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function reviewSupplierInvoiceController(req, res, next) {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      return res.status(400).json({ success: false, message: "Invalid supplier invoice ID." });
    }
    const parsed = reviewSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid review payload.",
        errors: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      });
    }
    const data = await reviewSupplierInvoice(idCheck.data, parsed.data, req.user.id);
    return res.status(200).json({
      success: true,
      message: `Supplier invoice ${data.internalNumber} marked ${data.status}.`,
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function voidSupplierInvoiceController(req, res, next) {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      return res.status(400).json({ success: false, message: "Invalid supplier invoice ID." });
    }
    const parsed = voidSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid void payload.",
        errors: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      });
    }
    const data = await voidSupplierInvoice(idCheck.data, parsed.data.reason, req.user.id);
    return res.status(200).json({
      success: true,
      message: `Supplier invoice ${data.internalNumber} voided.`,
      data,
    });
  } catch (error) {
    return next(error);
  }
}
