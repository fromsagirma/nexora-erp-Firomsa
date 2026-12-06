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

const SUPPLIER_INVOICE_INCLUDE = {
  supplier: {
    select: { id: true, name: true, email: true, phone: true },
  },
  purchaseOrder: {
    select: { id: true, status: true, orderDate: true, total: true },
  },
  createdBy: {
    select: { id: true, fullName: true, email: true },
  },
  reviewedBy: {
    select: { id: true, fullName: true, email: true },
  },
  voidedBy: {
    select: { id: true, fullName: true, email: true },
  },
  items: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: {
      product: { select: { id: true, sku: true, name: true, unit: true } },
    },
  },
};

function buildOrderBy(sort = "invoiceDate DESC") {
  const parts = (sort || "invoiceDate DESC").trim().split(/\s+/);
  const field = parts[0] || "invoiceDate";
  const dir = (parts[1] || "DESC").toLowerCase();
  const allowedFields = [
    "invoiceDate",
    "dueDate",
    "createdAt",
    "total",
    "internalNumber",
    "supplierInvoiceNumber",
    "status",
  ];
  if (!allowedFields.includes(field) || !["asc", "desc"].includes(dir)) {
    throw createHttpError(400, `Unsupported sort parameter: ${sort}`);
  }
  return [{ [field]: dir }, { id: "asc" }];
}

async function generateNextSupplierInvoiceNumber(tx, invoiceDate) {
  const year = new Date(invoiceDate).getUTCFullYear();
  const sequenceKey = `SUPPLIER_INVOICE_${year}`;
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
  return `SINV-${year}-${String(seqNum).padStart(5, "0")}`;
}

function classifyLineMatch({ qtyMismatch, priceMismatch }) {
  if (qtyMismatch && priceMismatch) return "QUANTITY_AND_PRICE_MISMATCH";
  if (qtyMismatch) return "QUANTITY_MISMATCH";
  if (priceMismatch) return "PRICE_MISMATCH";
  return "MATCHED";
}

function aggregateHeaderMatch(lineStatuses) {
  const hasQty = lineStatuses.some(
    (s) => s === "QUANTITY_MISMATCH" || s === "QUANTITY_AND_PRICE_MISMATCH"
  );
  const hasPrice = lineStatuses.some(
    (s) => s === "PRICE_MISMATCH" || s === "QUANTITY_AND_PRICE_MISMATCH"
  );
  if (hasQty && hasPrice) return "QUANTITY_AND_PRICE_MISMATCH";
  if (hasQty) return "QUANTITY_MISMATCH";
  if (hasPrice) return "PRICE_MISMATCH";
  return "MATCHED";
}

export async function listSupplierInvoices({
  page = 1,
  limit = 10,
  search,
  supplierId,
  purchaseOrderId,
  status,
  matchStatus,
  sort = "invoiceDate DESC",
} = {}) {
  const prisma = getPrisma();
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 10));
  const skip = (pageNum - 1) * limitNum;

  const trimmed = search?.trim();
  const where = {
    ...(supplierId ? { supplierId } : {}),
    ...(purchaseOrderId ? { purchaseOrderId } : {}),
    ...(status ? { status } : {}),
    ...(matchStatus ? { matchStatus } : {}),
    ...(trimmed
      ? {
          OR: [
            { internalNumber: { contains: trimmed, mode: "insensitive" } },
            { supplierInvoiceNumber: { contains: trimmed, mode: "insensitive" } },
            { supplierName: { contains: trimmed, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, items] = await Promise.all([
    prisma.supplierInvoice.count({ where }),
    prisma.supplierInvoice.findMany({
      where,
      skip,
      take: limitNum,
      orderBy: buildOrderBy(sort),
      include: SUPPLIER_INVOICE_INCLUDE,
    }),
  ]);

  return {
    items,
    total,
    page: pageNum,
    pages: Math.max(1, Math.ceil(total / limitNum)),
    limit: limitNum,
  };
}

export async function getSupplierInvoiceById(id) {
  const prisma = getPrisma();
  const invoice = await prisma.supplierInvoice.findUnique({
    where: { id },
    include: SUPPLIER_INVOICE_INCLUDE,
  });
  if (!invoice) {
    throw createHttpError(404, "Supplier invoice not found.");
  }
  return invoice;
}

export async function recordSupplierInvoice(
  {
    supplierId,
    purchaseOrderId,
    supplierInvoiceNumber,
    invoiceDate,
    dueDate,
    notes,
    items,
  },
  actorId,
  idempotencyKey = null
) {
  const prisma = getPrisma();
  const trimmedInvNumber = supplierInvoiceNumber?.trim();
  if (!trimmedInvNumber) {
    throw createHttpError(400, "Supplier invoice number is required.");
  }

  const invDate = invoiceDate ? new Date(invoiceDate) : new Date();
  const due = dueDate
    ? new Date(dueDate)
    : new Date(invDate.getTime() + 30 * 24 * 60 * 60 * 1000);

  if (Number.isNaN(invDate.getTime()) || Number.isNaN(due.getTime())) {
    throw createHttpError(400, "Invalid invoice date or due date.");
  }
  if (due < invDate) {
    throw createHttpError(400, "Due date cannot be earlier than invoice date.");
  }

  const poItemIds = items.map((i) => i.purchaseOrderItemId);
  if (new Set(poItemIds).size !== poItemIds.length) {
    throw createHttpError(400, "Duplicate purchase order items are not allowed in one invoice.");
  }

  const requestHash = computeRequestHash({
    supplierId,
    purchaseOrderId,
    supplierInvoiceNumber: trimmedInvNumber,
    invoiceDate: invoiceDate ?? null,
    dueDate: dueDate ?? null,
    notes: notes?.trim() || null,
    items: items.map((i) => ({
      purchaseOrderItemId: i.purchaseOrderItemId,
      quantityInvoiced: String(i.quantityInvoiced),
      unitCost: String(i.unitCost),
    })),
  });

  let ownerToken = null;
  if (idempotencyKey) {
    const claim = await claimIdempotencyKey({
      actorId,
      operation: "RECORD_SUPPLIER_INVOICE",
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
        SELECT "id" FROM "purchase_orders" WHERE "id" = ${purchaseOrderId}::uuid FOR UPDATE
      `;

      const supplier = await tx.supplier.findUnique({ where: { id: supplierId } });
      if (!supplier) {
        throw createHttpError(404, "Supplier not found.");
      }

      const po = await tx.purchaseOrder.findUnique({
        where: { id: purchaseOrderId },
        include: {
          items: {
            include: {
              product: true,
              receiptItems: {
                where: { purchaseReceipt: { status: "COMPLETED" } },
                select: { quantityReceived: true },
              },
              supplierInvoiceItems: {
                where: { supplierInvoice: { status: { not: "VOID" } } },
                select: { quantityInvoiced: true },
              },
            },
          },
        },
      });

      if (!po) {
        throw createHttpError(404, "Purchase order not found.");
      }
      if (po.supplierId !== supplierId) {
        throw createHttpError(
          422,
          "Selected purchase order does not belong to the selected supplier."
        );
      }
      if (!["ORDERED", "PARTIALLY_RECEIVED", "FULLY_RECEIVED"].includes(po.status)) {
        throw createHttpError(
          422,
          `Purchase order in status ${po.status} cannot be invoiced.`
        );
      }

      const duplicate = await tx.supplierInvoice.findFirst({
        where: {
          supplierId,
          supplierInvoiceNumber: trimmedInvNumber,
          status: { not: "VOID" },
        },
      });
      if (duplicate) {
        throw createHttpError(
          409,
          `Supplier invoice "${trimmedInvNumber}" has already been recorded for this supplier.`
        );
      }

      const poItemMap = new Map(po.items.map((item) => [item.id, item]));
      let subtotal = new Decimal(0);

      const preparedItems = items.map((line) => {
        const poItem = poItemMap.get(line.purchaseOrderItemId);
        if (!poItem) {
          throw createHttpError(
            422,
            `Purchase order item ${line.purchaseOrderItemId} does not belong to purchase order ${purchaseOrderId}.`
          );
        }

        const qtyInvoiced = new Decimal(line.quantityInvoiced);
        const unitCost = new Decimal(line.unitCost);
        if (qtyInvoiced.lte(0)) {
          throw createHttpError(400, "Invoiced quantity must be greater than zero.");
        }
        if (unitCost.lt(0)) {
          throw createHttpError(400, "Unit cost cannot be negative.");
        }

        const receivedQty = (poItem.receiptItems ?? []).reduce(
          (sum, ri) => sum.plus(ri.quantityReceived),
          new Decimal(0)
        );
        const previouslyInvoicedQty = (poItem.supplierInvoiceItems ?? []).reduce(
          (sum, si) => sum.plus(si.quantityInvoiced),
          new Decimal(0)
        );
        const cumulativeInvoiced = previouslyInvoicedQty.plus(qtyInvoiced);

        const qtyMismatch =
          cumulativeInvoiced.gt(receivedQty) || cumulativeInvoiced.gt(poItem.quantityOrdered);
        const priceMismatch = !unitCost.equals(poItem.unitCost);
        const lineMatchStatus = classifyLineMatch({ qtyMismatch, priceMismatch });

        const lineTotal = qtyInvoiced
          .mul(unitCost)
          .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
        subtotal = subtotal.plus(lineTotal);

        return {
          purchaseOrderItemId: poItem.id,
          productId: poItem.productId,
          productSku: poItem.product?.sku || "UNKNOWN",
          productName: poItem.product?.name || "Unknown Product",
          productUnit: poItem.product?.unit || "piece",
          quantityInvoiced: qtyInvoiced,
          unitCost,
          lineTotal,
          orderedQtySnapshot: poItem.quantityOrdered,
          receivedQtySnapshot: receivedQty,
          previouslyInvoicedSnapshot: previouslyInvoicedQty,
          poUnitCostSnapshot: poItem.unitCost,
          lineMatchStatus,
        };
      });

      const matchStatus = aggregateHeaderMatch(preparedItems.map((i) => i.lineMatchStatus));
      const status = matchStatus === "MATCHED" ? "MATCHED" : "DISCREPANCY";
      const internalNumber = await generateNextSupplierInvoiceNumber(tx, invDate);

      const created = await tx.supplierInvoice.create({
        data: {
          internalNumber,
          supplierInvoiceNumber: trimmedInvNumber,
          supplierId,
          purchaseOrderId,
          createdById: actorId,
          status,
          matchStatus,
          invoiceDate: invDate,
          dueDate: due,
          currency: "USD",
          subtotal,
          total: subtotal,
          notes: notes?.trim() || null,
          supplierName: supplier.name,
          items: {
            create: preparedItems,
          },
        },
        include: SUPPLIER_INVOICE_INCLUDE,
      });

      await recordAuditLog(tx, {
        actorId,
        action: "SUPPLIER_INVOICE_RECORDED",
        entityType: "SupplierInvoice",
        entityId: created.id,
        afterData: {
          internalNumber: created.internalNumber,
          supplierInvoiceNumber: created.supplierInvoiceNumber,
          supplierId,
          purchaseOrderId,
          status: created.status,
          matchStatus: created.matchStatus,
          total: created.total.toString(),
        },
      });

      if (idempotencyKey && ownerToken) {
        await completeIdempotencyKey(tx, {
          actorId,
          operation: "RECORD_SUPPLIER_INVOICE",
          idempotencyKey,
          ownerToken,
          status: "COMPLETED",
          responseCode: 201,
          responseBody: created,
        });
      }

      return created;
    });

    return result;
  } catch (error) {
    if (idempotencyKey && ownerToken) {
      await prisma.idempotencyKey
        .updateMany({
          where: {
            actorId,
            operation: "RECORD_SUPPLIER_INVOICE",
            key: idempotencyKey,
            ownerToken,
          },
          data: { status: "FAILED" },
        })
        .catch(() => {});
    }

    if (error.code === "P2002") {
      throw createHttpError(
        409,
        `Supplier invoice "${trimmedInvNumber}" has already been recorded for this supplier.`
      );
    }
    throw error;
  }
}

export async function reviewSupplierInvoice(id, { decision, reviewNotes }, actorId) {
  const prisma = getPrisma();
  if (!["APPROVED", "DISPUTED"].includes(decision)) {
    throw createHttpError(400, "Review decision must be APPROVED or DISPUTED.");
  }

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT "id" FROM "supplier_invoices" WHERE "id" = ${id}::uuid FOR UPDATE
    `;

    const existing = await tx.supplierInvoice.findUnique({ where: { id } });
    if (!existing) {
      throw createHttpError(404, "Supplier invoice not found.");
    }
    if (existing.status === "VOID") {
      throw createHttpError(409, "Voided supplier invoices cannot be reviewed.");
    }

    const updated = await tx.supplierInvoice.update({
      where: { id },
      data: {
        status: decision,
        reviewNotes: reviewNotes?.trim() || null,
        reviewedById: actorId,
        reviewedAt: new Date(),
      },
      include: SUPPLIER_INVOICE_INCLUDE,
    });

    await recordAuditLog(tx, {
      actorId,
      action: decision === "APPROVED" ? "SUPPLIER_INVOICE_APPROVED" : "SUPPLIER_INVOICE_DISPUTED",
      entityType: "SupplierInvoice",
      entityId: id,
      beforeData: { status: existing.status },
      afterData: { status: updated.status, reviewNotes: updated.reviewNotes },
    });

    return updated;
  });
}

export async function voidSupplierInvoice(id, reason, actorId) {
  const prisma = getPrisma();
  const trimmedReason = reason?.trim();
  if (!trimmedReason) {
    throw createHttpError(400, "Void reason is required.");
  }

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT "id" FROM "supplier_invoices" WHERE "id" = ${id}::uuid FOR UPDATE
    `;

    const existing = await tx.supplierInvoice.findUnique({ where: { id } });
    if (!existing) {
      throw createHttpError(404, "Supplier invoice not found.");
    }
    if (existing.status === "VOID") {
      throw createHttpError(409, "Supplier invoice is already voided.");
    }
    if (Number(existing.amountPaid) > 0) {
      throw createHttpError(
        409,
        "Cannot void a supplier invoice with recorded payments. Reverse active payments first."
      );
    }

    const updated = await tx.supplierInvoice.update({
      where: { id },
      data: {
        status: "VOID",
        voidReason: trimmedReason,
        voidedAt: new Date(),
        voidedById: actorId,
      },
      include: SUPPLIER_INVOICE_INCLUDE,
    });

    await recordAuditLog(tx, {
      actorId,
      action: "SUPPLIER_INVOICE_VOIDED",
      entityType: "SupplierInvoice",
      entityId: id,
      beforeData: { status: existing.status },
      afterData: { status: updated.status, voidReason: trimmedReason },
    });

    return updated;
  });
}
