import { z } from "zod";
import {
  createSalesInvoiceFromOrder,
  getSalesInvoiceById,
  listSalesInvoices,
  voidSalesInvoice,
} from "../services/salesInvoice.service.js";
import { buildSalesInvoicePdfBuffer } from "../services/invoicePdf.service.js";

const uuidSchema = z.string().uuid("Invalid UUID format.");

const listInvoicesQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(10),
  search: z.string().trim().optional(),
  status: z.enum(["ISSUED", "PARTIALLY_PAID", "PAID", "VOID"]).optional(),
  customerId: z.string().uuid().optional(),
  salesOrderId: z.string().uuid().optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  sort: z.string().trim().optional().default("invoiceDate DESC"),
});

const createInvoiceBodySchema = z.object({
  invoiceDate: z.string().trim().optional(),
  dueDate: z.string().trim().optional(),
  notes: z.string().trim().max(500, "Notes cannot exceed 500 characters.").optional(),
});

const voidInvoiceBodySchema = z.object({
  reason: z.string().trim().min(1, "Void reason is required.").max(500),
});

export async function listSalesInvoicesController(req, res, next) {
  try {
    const parsed = listInvoicesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid sales invoice query parameters.",
        errors: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      });
    }
    const data = await listSalesInvoices(parsed.data);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function getSalesInvoiceController(req, res, next) {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      return res.status(400).json({ success: false, message: "Invalid sales invoice ID." });
    }
    const data = await getSalesInvoiceById(idCheck.data);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function createSalesInvoiceFromOrderController(req, res, next) {
  try {
    const orderIdCheck = uuidSchema.safeParse(req.params.orderId);
    if (!orderIdCheck.success) {
      return res.status(400).json({ success: false, message: "Invalid sales order ID." });
    }
    const parsed = createInvoiceBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid sales invoice payload.",
        errors: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      });
    }
    const idempotencyKey = req.get("X-Idempotency-Key")?.trim() || null;
    const data = await createSalesInvoiceFromOrder(
      orderIdCheck.data,
      parsed.data,
      req.user.id,
      idempotencyKey
    );
    return res.status(201).json({
      success: true,
      message: `Invoice ${data.invoiceNumber} issued successfully.`,
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function voidSalesInvoiceController(req, res, next) {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      return res.status(400).json({ success: false, message: "Invalid sales invoice ID." });
    }
    const parsed = voidInvoiceBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid void payload.",
        errors: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      });
    }
    const data = await voidSalesInvoice(idCheck.data, parsed.data.reason, req.user.id);
    return res.status(200).json({
      success: true,
      message: `Invoice ${data.invoiceNumber} voided.`,
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function downloadSalesInvoicePdfController(req, res, next) {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      return res.status(400).json({ success: false, message: "Invalid sales invoice ID." });
    }
    const invoice = await getSalesInvoiceById(idCheck.data);
    const pdfBuffer = await buildSalesInvoicePdfBuffer(invoice);
    const safeFilename = String(invoice.invoiceNumber || "invoice").replace(/[^a-zA-Z0-9_-]/g, "_");

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${safeFilename}.pdf"`);
    res.setHeader("Content-Length", pdfBuffer.length);
    return res.status(200).send(pdfBuffer);
  } catch (error) {
    return next(error);
  }
}
