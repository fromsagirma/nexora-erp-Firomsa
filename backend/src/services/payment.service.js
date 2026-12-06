import { Prisma } from "@prisma/client";
import {
  claimIdempotencyKey,
  completeIdempotencyKey,
  computeRequestHash,
  getPrisma,
} from "./inventory.service.js";
import { recordAuditLog } from "./audit.service.js";

const Decimal = Prisma.Decimal;

function createHttpError(status, message, code) {
  const err = new Error(message);
  err.status = status;
  if (code) err.code = code;
  return err;
}

async function generateNextPaymentNumber(tx, keyPrefix, codePrefix, paymentDate) {
  const year = new Date(paymentDate).getUTCFullYear();
  const sequenceKey = `${keyPrefix}_${year}`;
  const rows = await tx.$queryRaw`
    INSERT INTO "document_sequences" ("id", "key", "lastValue", "createdAt", "updatedAt")
    VALUES (gen_random_uuid(), ${sequenceKey}, 1, NOW(), NOW())
    ON CONFLICT ("key")
    DO UPDATE SET
      "lastValue" = "document_sequences"."lastValue" + 1,
      "updatedAt" = NOW()
    RETURNING "lastValue"
  `;
  const seqNum = Number(rows?.[0]?.lastValue ?? 1);
  return `${codePrefix}-${year}-${String(seqNum).padStart(5, "0")}`;
}

const PAYMENT_USER_SELECT = {
  select: { id: true, fullName: true, email: true },
};

export async function listCustomerInvoicePayments(salesInvoiceId) {
  const prisma = getPrisma();
  const invoice = await prisma.salesInvoice.findUnique({
    where: { id: salesInvoiceId },
    select: {
      id: true,
      invoiceNumber: true,
      customerId: true,
      customerName: true,
      status: true,
      currency: true,
      total: true,
      amountPaid: true,
      dueDate: true,
    },
  });
  if (!invoice) {
    throw createHttpError(404, "Sales invoice not found.");
  }

  const payments = await prisma.customerPayment.findMany({
    where: { salesInvoiceId },
    orderBy: [{ paymentDate: "desc" }, { createdAt: "desc" }],
    include: {
      recordedBy: PAYMENT_USER_SELECT,
      reversedBy: PAYMENT_USER_SELECT,
    },
  });

  const outstandingAmount = Decimal.max(
    new Decimal(0),
    new Decimal(invoice.total).minus(invoice.amountPaid)
  ).toFixed(2);

  return {
    invoice: {
      ...invoice,
      outstandingAmount,
      isOverdue:
        invoice.status !== "VOID" &&
        Number(outstandingAmount) > 0 &&
        new Date(invoice.dueDate) < new Date(),
    },
    payments,
  };
}

export async function recordCustomerPayment(
  salesInvoiceId,
  { amount, paymentDate, method, reference, notes },
  actorId,
  idempotencyKey = null
) {
  const prisma = getPrisma();
  const parsedAmount = new Decimal(amount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  if (parsedAmount.lte(0)) {
    throw createHttpError(400, "Payment amount must be greater than zero.");
  }

  const payDate = paymentDate ? new Date(paymentDate) : new Date();
  if (Number.isNaN(payDate.getTime())) {
    throw createHttpError(400, "Invalid payment date.");
  }

  const requestHash = computeRequestHash({
    salesInvoiceId,
    amount: parsedAmount.toFixed(2),
    paymentDate: paymentDate ?? null,
    method,
    reference: reference?.trim() || null,
    notes: notes?.trim() || null,
  });

  let ownerToken = null;
  if (idempotencyKey) {
    const claim = await claimIdempotencyKey({
      actorId,
      operation: "RECORD_CUSTOMER_PAYMENT",
      idempotencyKey,
      requestHash,
    });
    if (claim.cached) {
      return claim.keyRecord.responseBody;
    }
    ownerToken = claim.ownerToken;
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT "id" FROM "sales_invoices" WHERE "id" = ${salesInvoiceId}::uuid FOR UPDATE
      `;

      const invoice = await tx.salesInvoice.findUnique({ where: { id: salesInvoiceId } });
      if (!invoice) {
        throw createHttpError(404, "Sales invoice not found.");
      }
      if (invoice.status === "VOID") {
        throw createHttpError(422, "Cannot record payment against a voided sales invoice.");
      }
      if (invoice.status === "PAID") {
        throw createHttpError(409, "Sales invoice is already fully paid.");
      }

      const outstanding = new Decimal(invoice.total).minus(invoice.amountPaid);
      if (parsedAmount.gt(outstanding)) {
        throw createHttpError(
          422,
          `Payment amount ($${parsedAmount.toFixed(2)}) exceeds outstanding balance ($${outstanding.toFixed(2)}).`
        );
      }

      const newAmountPaid = new Decimal(invoice.amountPaid)
        .plus(parsedAmount)
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      const nextStatus = newAmountPaid.equals(invoice.total) ? "PAID" : "PARTIALLY_PAID";
      const paymentNumber = await generateNextPaymentNumber(
        tx,
        "CUSTOMER_PAYMENT",
        "CPAY",
        payDate
      );

      const payment = await tx.customerPayment.create({
        data: {
          paymentNumber,
          salesInvoiceId: invoice.id,
          customerId: invoice.customerId,
          recordedById: actorId,
          amount: parsedAmount,
          currency: invoice.currency || "USD",
          paymentDate: payDate,
          method,
          reference: reference?.trim() || null,
          notes: notes?.trim() || null,
          status: "POSTED",
        },
        include: {
          recordedBy: PAYMENT_USER_SELECT,
          reversedBy: PAYMENT_USER_SELECT,
        },
      });

      const updatedInvoice = await tx.salesInvoice.update({
        where: { id: invoice.id },
        data: {
          amountPaid: newAmountPaid,
          status: nextStatus,
        },
      });

      await recordAuditLog(tx, {
        actorId,
        action: "CUSTOMER_PAYMENT_RECORDED",
        entityType: "CustomerPayment",
        entityId: payment.id,
        afterData: {
          paymentNumber: payment.paymentNumber,
          salesInvoiceId: invoice.id,
          amount: parsedAmount.toFixed(2),
          method,
          invoiceStatus: updatedInvoice.status,
          amountPaid: updatedInvoice.amountPaid.toString(),
        },
      });

      const responsePayload = { payment, invoice: updatedInvoice };

      if (idempotencyKey && ownerToken) {
        await completeIdempotencyKey(tx, {
          actorId,
          operation: "RECORD_CUSTOMER_PAYMENT",
          idempotencyKey,
          ownerToken,
          status: "COMPLETED",
          responseCode: 201,
          responseBody: responsePayload,
        });
      }

      return responsePayload;
    });

    return result;
  } catch (error) {
    if (idempotencyKey && ownerToken) {
      await prisma.idempotencyKey
        .updateMany({
          where: {
            actorId,
            operation: "RECORD_CUSTOMER_PAYMENT",
            key: idempotencyKey,
            ownerToken,
          },
          data: { status: "FAILED" },
        })
        .catch(() => {});
    }
    throw error;
  }
}

export async function reverseCustomerPayment(
  paymentId,
  reason,
  actorId,
  idempotencyKey = null
) {
  const prisma = getPrisma();
  const trimmedReason = reason?.trim();
  if (!trimmedReason) {
    throw createHttpError(400, "Reversal reason is required.");
  }

  const requestHash = computeRequestHash({ paymentId, reason: trimmedReason });
  let ownerToken = null;

  if (idempotencyKey) {
    const claim = await claimIdempotencyKey({
      actorId,
      operation: "REVERSE_CUSTOMER_PAYMENT",
      idempotencyKey,
      requestHash,
    });
    if (claim.cached) {
      return claim.keyRecord.responseBody;
    }
    ownerToken = claim.ownerToken;
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.customerPayment.findUnique({ where: { id: paymentId } });
      if (!existing) {
        throw createHttpError(404, "Customer payment not found.");
      }

      await tx.$queryRaw`
        SELECT "id" FROM "sales_invoices" WHERE "id" = ${existing.salesInvoiceId}::uuid FOR UPDATE
      `;
      await tx.$queryRaw`
        SELECT "id" FROM "customer_payments" WHERE "id" = ${paymentId}::uuid FOR UPDATE
      `;

      const lockedPayment = await tx.customerPayment.findUnique({ where: { id: paymentId } });
      if (lockedPayment.status === "REVERSED") {
        throw createHttpError(409, "Customer payment is already reversed.");
      }

      const invoice = await tx.salesInvoice.findUnique({
        where: { id: existing.salesInvoiceId },
      });

      const newAmountPaid = Decimal.max(
        new Decimal(0),
        new Decimal(invoice.amountPaid).minus(lockedPayment.amount)
      ).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

      const nextStatus = newAmountPaid.equals(0)
        ? "ISSUED"
        : newAmountPaid.equals(invoice.total)
          ? "PAID"
          : "PARTIALLY_PAID";

      const reversed = await tx.customerPayment.update({
        where: { id: paymentId },
        data: {
          status: "REVERSED",
          reversalReason: trimmedReason,
          reversedAt: new Date(),
          reversedById: actorId,
        },
        include: {
          recordedBy: PAYMENT_USER_SELECT,
          reversedBy: PAYMENT_USER_SELECT,
        },
      });

      const updatedInvoice = await tx.salesInvoice.update({
        where: { id: invoice.id },
        data: {
          amountPaid: newAmountPaid,
          status: nextStatus,
        },
      });

      await recordAuditLog(tx, {
        actorId,
        action: "CUSTOMER_PAYMENT_REVERSED",
        entityType: "CustomerPayment",
        entityId: paymentId,
        beforeData: { status: "POSTED", amountPaid: invoice.amountPaid.toString() },
        afterData: {
          status: "REVERSED",
          reversalReason: trimmedReason,
          invoiceStatus: updatedInvoice.status,
          amountPaid: updatedInvoice.amountPaid.toString(),
        },
      });

      const responsePayload = { payment: reversed, invoice: updatedInvoice };

      if (idempotencyKey && ownerToken) {
        await completeIdempotencyKey(tx, {
          actorId,
          operation: "REVERSE_CUSTOMER_PAYMENT",
          idempotencyKey,
          ownerToken,
          status: "COMPLETED",
          responseCode: 200,
          responseBody: responsePayload,
        });
      }

      return responsePayload;
    });

    return result;
  } catch (error) {
    if (idempotencyKey && ownerToken) {
      await prisma.idempotencyKey
        .updateMany({
          where: {
            actorId,
            operation: "REVERSE_CUSTOMER_PAYMENT",
            key: idempotencyKey,
            ownerToken,
          },
          data: { status: "FAILED" },
        })
        .catch(() => {});
    }
    throw error;
  }
}

export async function listSupplierInvoicePayments(supplierInvoiceId) {
  const prisma = getPrisma();
  const invoice = await prisma.supplierInvoice.findUnique({
    where: { id: supplierInvoiceId },
    select: {
      id: true,
      internalNumber: true,
      supplierInvoiceNumber: true,
      supplierId: true,
      supplierName: true,
      status: true,
      matchStatus: true,
      currency: true,
      total: true,
      amountPaid: true,
      dueDate: true,
    },
  });
  if (!invoice) {
    throw createHttpError(404, "Supplier invoice not found.");
  }

  const payments = await prisma.supplierPayment.findMany({
    where: { supplierInvoiceId },
    orderBy: [{ paymentDate: "desc" }, { createdAt: "desc" }],
    include: {
      recordedBy: PAYMENT_USER_SELECT,
      reversedBy: PAYMENT_USER_SELECT,
    },
  });

  const outstandingAmount = Decimal.max(
    new Decimal(0),
    new Decimal(invoice.total).minus(invoice.amountPaid)
  ).toFixed(2);

  return {
    invoice: {
      ...invoice,
      outstandingAmount,
      isOverdue:
        invoice.status !== "VOID" &&
        Number(outstandingAmount) > 0 &&
        new Date(invoice.dueDate) < new Date(),
    },
    payments,
  };
}

export async function recordSupplierPayment(
  supplierInvoiceId,
  { amount, paymentDate, method, reference, notes },
  actorId,
  idempotencyKey = null
) {
  const prisma = getPrisma();
  const parsedAmount = new Decimal(amount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  if (parsedAmount.lte(0)) {
    throw createHttpError(400, "Payment amount must be greater than zero.");
  }

  const payDate = paymentDate ? new Date(paymentDate) : new Date();
  if (Number.isNaN(payDate.getTime())) {
    throw createHttpError(400, "Invalid payment date.");
  }

  const requestHash = computeRequestHash({
    supplierInvoiceId,
    amount: parsedAmount.toFixed(2),
    paymentDate: paymentDate ?? null,
    method,
    reference: reference?.trim() || null,
    notes: notes?.trim() || null,
  });

  let ownerToken = null;
  if (idempotencyKey) {
    const claim = await claimIdempotencyKey({
      actorId,
      operation: "RECORD_SUPPLIER_PAYMENT",
      idempotencyKey,
      requestHash,
    });
    if (claim.cached) {
      return claim.keyRecord.responseBody;
    }
    ownerToken = claim.ownerToken;
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT "id" FROM "supplier_invoices" WHERE "id" = ${supplierInvoiceId}::uuid FOR UPDATE
      `;

      const invoice = await tx.supplierInvoice.findUnique({ where: { id: supplierInvoiceId } });
      if (!invoice) {
        throw createHttpError(404, "Supplier invoice not found.");
      }
      if (invoice.status === "VOID") {
        throw createHttpError(422, "Cannot record payment against a voided supplier invoice.");
      }
      if (invoice.status === "DISPUTED") {
        throw createHttpError(422, "Cannot record payment against a DISPUTED supplier invoice.");
      }
      if (invoice.status === "DISCREPANCY") {
        throw createHttpError(
          422,
          "Discrepancy supplier invoices must be APPROVED before recording payment."
        );
      }
      if (invoice.status === "PAID") {
        throw createHttpError(409, "Supplier invoice is already fully paid.");
      }

      const outstanding = new Decimal(invoice.total).minus(invoice.amountPaid);
      if (parsedAmount.gt(outstanding)) {
        throw createHttpError(
          422,
          `Payment amount ($${parsedAmount.toFixed(2)}) exceeds outstanding balance ($${outstanding.toFixed(2)}).`
        );
      }

      const newAmountPaid = new Decimal(invoice.amountPaid)
        .plus(parsedAmount)
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      const nextStatus = newAmountPaid.equals(invoice.total) ? "PAID" : "PARTIALLY_PAID";
      const paymentNumber = await generateNextPaymentNumber(
        tx,
        "SUPPLIER_PAYMENT",
        "SPAY",
        payDate
      );

      const payment = await tx.supplierPayment.create({
        data: {
          paymentNumber,
          supplierInvoiceId: invoice.id,
          supplierId: invoice.supplierId,
          recordedById: actorId,
          amount: parsedAmount,
          currency: invoice.currency || "USD",
          paymentDate: payDate,
          method,
          reference: reference?.trim() || null,
          notes: notes?.trim() || null,
          status: "POSTED",
        },
        include: {
          recordedBy: PAYMENT_USER_SELECT,
          reversedBy: PAYMENT_USER_SELECT,
        },
      });

      const updatedInvoice = await tx.supplierInvoice.update({
        where: { id: invoice.id },
        data: {
          amountPaid: newAmountPaid,
          status: nextStatus,
        },
      });

      await recordAuditLog(tx, {
        actorId,
        action: "SUPPLIER_PAYMENT_RECORDED",
        entityType: "SupplierPayment",
        entityId: payment.id,
        afterData: {
          paymentNumber: payment.paymentNumber,
          supplierInvoiceId: invoice.id,
          amount: parsedAmount.toFixed(2),
          method,
          invoiceStatus: updatedInvoice.status,
          amountPaid: updatedInvoice.amountPaid.toString(),
        },
      });

      const responsePayload = { payment, invoice: updatedInvoice };

      if (idempotencyKey && ownerToken) {
        await completeIdempotencyKey(tx, {
          actorId,
          operation: "RECORD_SUPPLIER_PAYMENT",
          idempotencyKey,
          ownerToken,
          status: "COMPLETED",
          responseCode: 201,
          responseBody: responsePayload,
        });
      }

      return responsePayload;
    });

    return result;
  } catch (error) {
    if (idempotencyKey && ownerToken) {
      await prisma.idempotencyKey
        .updateMany({
          where: {
            actorId,
            operation: "RECORD_SUPPLIER_PAYMENT",
            key: idempotencyKey,
            ownerToken,
          },
          data: { status: "FAILED" },
        })
        .catch(() => {});
    }
    throw error;
  }
}

export async function reverseSupplierPayment(
  paymentId,
  reason,
  actorId,
  idempotencyKey = null
) {
  const prisma = getPrisma();
  const trimmedReason = reason?.trim();
  if (!trimmedReason) {
    throw createHttpError(400, "Reversal reason is required.");
  }

  const requestHash = computeRequestHash({ paymentId, reason: trimmedReason });
  let ownerToken = null;

  if (idempotencyKey) {
    const claim = await claimIdempotencyKey({
      actorId,
      operation: "REVERSE_SUPPLIER_PAYMENT",
      idempotencyKey,
      requestHash,
    });
    if (claim.cached) {
      return claim.keyRecord.responseBody;
    }
    ownerToken = claim.ownerToken;
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.supplierPayment.findUnique({ where: { id: paymentId } });
      if (!existing) {
        throw createHttpError(404, "Supplier payment not found.");
      }

      await tx.$queryRaw`
        SELECT "id" FROM "supplier_invoices" WHERE "id" = ${existing.supplierInvoiceId}::uuid FOR UPDATE
      `;
      await tx.$queryRaw`
        SELECT "id" FROM "supplier_payments" WHERE "id" = ${paymentId}::uuid FOR UPDATE
      `;

      const lockedPayment = await tx.supplierPayment.findUnique({ where: { id: paymentId } });
      if (lockedPayment.status === "REVERSED") {
        throw createHttpError(409, "Supplier payment is already reversed.");
      }

      const invoice = await tx.supplierInvoice.findUnique({
        where: { id: existing.supplierInvoiceId },
      });

      const newAmountPaid = Decimal.max(
        new Decimal(0),
        new Decimal(invoice.amountPaid).minus(lockedPayment.amount)
      ).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

      let nextStatus = "PARTIALLY_PAID";
      if (newAmountPaid.equals(invoice.total)) {
        nextStatus = "PAID";
      } else if (newAmountPaid.equals(0)) {
        nextStatus = invoice.reviewedAt
          ? "APPROVED"
          : invoice.matchStatus === "MATCHED"
            ? "MATCHED"
            : "DISCREPANCY";
      }

      const reversed = await tx.supplierPayment.update({
        where: { id: paymentId },
        data: {
          status: "REVERSED",
          reversalReason: trimmedReason,
          reversedAt: new Date(),
          reversedById: actorId,
        },
        include: {
          recordedBy: PAYMENT_USER_SELECT,
          reversedBy: PAYMENT_USER_SELECT,
        },
      });

      const updatedInvoice = await tx.supplierInvoice.update({
        where: { id: invoice.id },
        data: {
          amountPaid: newAmountPaid,
          status: nextStatus,
        },
      });

      await recordAuditLog(tx, {
        actorId,
        action: "SUPPLIER_PAYMENT_REVERSED",
        entityType: "SupplierPayment",
        entityId: paymentId,
        beforeData: { status: "POSTED", amountPaid: invoice.amountPaid.toString() },
        afterData: {
          status: "REVERSED",
          reversalReason: trimmedReason,
          invoiceStatus: updatedInvoice.status,
          amountPaid: updatedInvoice.amountPaid.toString(),
        },
      });

      const responsePayload = { payment: reversed, invoice: updatedInvoice };

      if (idempotencyKey && ownerToken) {
        await completeIdempotencyKey(tx, {
          actorId,
          operation: "REVERSE_SUPPLIER_PAYMENT",
          idempotencyKey,
          ownerToken,
          status: "COMPLETED",
          responseCode: 200,
          responseBody: responsePayload,
        });
      }

      return responsePayload;
    });

    return result;
  } catch (error) {
    if (idempotencyKey && ownerToken) {
      await prisma.idempotencyKey
        .updateMany({
          where: {
            actorId,
            operation: "REVERSE_SUPPLIER_PAYMENT",
            key: idempotencyKey,
            ownerToken,
          },
          data: { status: "FAILED" },
        })
        .catch(() => {});
    }
    throw error;
  }
}
