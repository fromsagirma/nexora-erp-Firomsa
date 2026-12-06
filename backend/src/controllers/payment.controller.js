import { z } from "zod";
import {
  listCustomerInvoicePayments,
  listSupplierInvoicePayments,
  recordCustomerPayment,
  recordSupplierPayment,
  reverseCustomerPayment,
  reverseSupplierPayment,
} from "../services/payment.service.js";

const uuidSchema = z.string().uuid("Invalid UUID format.");

const positiveAmountString = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim())
  .refine((v) => /^\d{1,16}(\.\d{1,2})?$/.test(v) && Number(v) > 0, {
    message: "Positive amount with up to 2 decimal places is required.",
  });

const recordPaymentSchema = z.object({
  amount: positiveAmountString,
  paymentDate: z.string().trim().optional(),
  method: z.enum(["CASH", "BANK_TRANSFER", "CHEQUE", "MOBILE_MONEY", "CARD", "OTHER"]),
  reference: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(500).optional(),
});

const reversePaymentSchema = z.object({
  reason: z.string().trim().min(1, "Reversal reason is required.").max(500),
});

export async function listCustomerPaymentsController(req, res, next) {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      return res.status(400).json({ success: false, message: "Invalid sales invoice ID." });
    }
    const data = await listCustomerInvoicePayments(idCheck.data);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function recordCustomerPaymentController(req, res, next) {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      return res.status(400).json({ success: false, message: "Invalid sales invoice ID." });
    }
    const parsed = recordPaymentSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer payment payload.",
        errors: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      });
    }
    const idempotencyKey = req.get("X-Idempotency-Key")?.trim() || null;
    const data = await recordCustomerPayment(idCheck.data, parsed.data, req.user.id, idempotencyKey);
    return res.status(201).json({
      success: true,
      message: `Payment ${data.payment.paymentNumber} recorded successfully.`,
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function reverseCustomerPaymentController(req, res, next) {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      return res.status(400).json({ success: false, message: "Invalid customer payment ID." });
    }
    const parsed = reversePaymentSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid reversal payload.",
        errors: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      });
    }
    const idempotencyKey = req.get("X-Idempotency-Key")?.trim() || null;
    const data = await reverseCustomerPayment(
      idCheck.data,
      parsed.data.reason,
      req.user.id,
      idempotencyKey
    );
    return res.status(200).json({
      success: true,
      message: `Payment ${data.payment.paymentNumber} reversed.`,
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listSupplierPaymentsController(req, res, next) {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      return res.status(400).json({ success: false, message: "Invalid supplier invoice ID." });
    }
    const data = await listSupplierInvoicePayments(idCheck.data);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
}

export async function recordSupplierPaymentController(req, res, next) {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      return res.status(400).json({ success: false, message: "Invalid supplier invoice ID." });
    }
    const parsed = recordPaymentSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid supplier payment payload.",
        errors: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      });
    }
    const idempotencyKey = req.get("X-Idempotency-Key")?.trim() || null;
    const data = await recordSupplierPayment(idCheck.data, parsed.data, req.user.id, idempotencyKey);
    return res.status(201).json({
      success: true,
      message: `Payment ${data.payment.paymentNumber} recorded successfully.`,
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function reverseSupplierPaymentController(req, res, next) {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      return res.status(400).json({ success: false, message: "Invalid supplier payment ID." });
    }
    const parsed = reversePaymentSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid reversal payload.",
        errors: parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      });
    }
    const idempotencyKey = req.get("X-Idempotency-Key")?.trim() || null;
    const data = await reverseSupplierPayment(
      idCheck.data,
      parsed.data.reason,
      req.user.id,
      idempotencyKey
    );
    return res.status(200).json({
      success: true,
      message: `Payment ${data.payment.paymentNumber} reversed.`,
      data,
    });
  } catch (error) {
    return next(error);
  }
}
