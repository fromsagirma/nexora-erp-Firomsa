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

const SALES_INVOICE_INCLUDE = {
  customer: {
    select: { id: true, name: true, email: true, phone: true, address: true },
  },
  salesOrder: {
    select: { id: true, status: true, orderDate: true, total: true },
  },
  createdBy: {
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
  const allowedFields = ["invoiceDate", "dueDate", "createdAt", "total", "invoiceNumber", "status"];
  if (!allowedFields.includes(field) || !["asc", "desc"].includes(dir)) {
    throw createHttpError(400, `Unsupported sort parameter: ${sort}`);
  }
  return [{ [field]: dir }, { id: "asc" }];
}

/**
 * Atomically increments and returns the next sequential invoice number
 * (e.g. INV-2026-00001) inside the active database transaction.
 */
async function generateNextInvoiceNumber(tx, invoiceDate) {
  const year = new Date(invoiceDate).getUTCFullYear();
  const sequenceKey = `SALES_INVOICE_${year}`;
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
  return `INV-${year}-${String(seqNum).padStart(5, "0")}`;
}

export async function listSalesInvoices({
  page = 1,
  limit = 10,
  search,
  status,
  customerId,
  salesOrderId,
  from,
  to,
  sort = "invoiceDate DESC",
} = {}) {
  const prisma = getPrisma();
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 10));
  const skip = (pageNum - 1) * limitNum;

  const trimmed = search?.trim();
  const dateFilter = {};
  if (from) dateFilter.gte = new Date(from);
  if (to) dateFilter.lte = new Date(to);

  const where = {
    ...(status ? { status } : {}),
    ...(customerId ? { customerId } : {}),
    ...(salesOrderId ? { salesOrderId } : {}),
    ...(Object.keys(dateFilter).length > 0 ? { invoiceDate: dateFilter } : {}),
    ...(trimmed
      ? {
          OR: [
            { invoiceNumber: { contains: trimmed, mode: "insensitive" } },
            { customerName: { contains: trimmed, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, items] = await Promise.all([
    prisma.salesInvoice.count({ where }),
    prisma.salesInvoice.findMany({
      where,
      skip,
      take: limitNum,
      orderBy: buildOrderBy(sort),
      include: SALES_INVOICE_INCLUDE,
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

export async function getSalesInvoiceById(id) {
  const prisma = getPrisma();
  const invoice = await prisma.salesInvoice.findUnique({
    where: { id },
    include: SALES_INVOICE_INCLUDE,
  });
  if (!invoice) {
    throw createHttpError(404, "Sales invoice not found.");
  }
  return invoice;
}

export async function createSalesInvoiceFromOrder(
  salesOrderId,
  { invoiceDate, dueDate, notes } = {},
  actorId,
  idempotencyKey = null
) {
  const prisma = getPrisma();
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

  const requestHash = computeRequestHash({
    salesOrderId,
    invoiceDate: invoiceDate ?? null,
    dueDate: dueDate ?? null,
    notes: notes?.trim() || null,
  });

  let ownerToken = null;
  if (idempotencyKey) {
    const claim = await claimIdempotencyKey({
      actorId,
      operation: "CREATE_SALES_INVOICE",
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
        SELECT "id" FROM "sales_orders" WHERE "id" = ${salesOrderId}::uuid FOR UPDATE
      `;

      const order = await tx.salesOrder.findUnique({
        where: { id: salesOrderId },
        include: {
          customer: true,
          items: {
            include: {
              product: true,
            },
          },
        },
      });

      if (!order) {
        throw createHttpError(404, "Sales order not found.");
      }
      if (order.status !== "FULFILLED") {
        throw createHttpError(
          422,
          `Only FULFILLED sales orders can be invoiced (current status: ${order.status}).`
        );
      }
      if (!order.customer) {
        throw createHttpError(422, "Sales order has no associated customer.");
      }
      if (!order.items || order.items.length === 0) {
        throw createHttpError(422, "Sales order has no line items to invoice.");
      }

      const existingActive = await tx.salesInvoice.findFirst({
        where: {
          salesOrderId,
          status: { not: "VOID" },
        },
      });

      if (existingActive) {
        throw createHttpError(
          409,
          `An active invoice (${existingActive.invoiceNumber}) already exists for this sales order.`
        );
      }

      let subtotal = new Decimal(0);
      const preparedItems = order.items.map((item) => {
        const qty = new Decimal(item.quantity);
        const unitPrice = new Decimal(item.unitPrice);
        const lineTotal = qty.mul(unitPrice).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
        subtotal = subtotal.plus(lineTotal);

        return {
          salesOrderItemId: item.id,
          productId: item.productId,
          productSku: item.product?.sku || "UNKNOWN",
          productName: item.product?.name || "Unknown Product",
          productUnit: item.product?.unit || "piece",
          quantity: qty,
          unitPrice,
          lineTotal,
        };
      });

      const total = subtotal;
      const invoiceNumber = await generateNextInvoiceNumber(tx, invDate);

      const created = await tx.salesInvoice.create({
        data: {
          invoiceNumber,
          salesOrderId: order.id,
          customerId: order.customerId,
          createdById: actorId,
          status: "ISSUED",
          invoiceDate: invDate,
          dueDate: due,
          currency: "USD",
          subtotal,
          total,
          notes: notes?.trim() || null,
          customerName: order.customer.name,
          customerEmail: order.customer.email || null,
          customerPhone: order.customer.phone || null,
          customerAddress: order.customer.address || null,
          items: {
            create: preparedItems,
          },
        },
        include: SALES_INVOICE_INCLUDE,
      });

      await recordAuditLog(tx, {
        actorId,
        action: "SALES_INVOICE_CREATED",
        entityType: "SalesInvoice",
        entityId: created.id,
        afterData: {
          invoiceNumber: created.invoiceNumber,
          salesOrderId: created.salesOrderId,
          customerId: created.customerId,
          status: created.status,
          total: created.total.toString(),
        },
      });

      if (idempotencyKey && ownerToken) {
        await completeIdempotencyKey(tx, {
          actorId,
          operation: "CREATE_SALES_INVOICE",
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
            operation: "CREATE_SALES_INVOICE",
            key: idempotencyKey,
            ownerToken,
          },
          data: { status: "FAILED" },
        })
        .catch(() => {});
    }

    if (error.code === "P2002") {
      throw createHttpError(409, "Duplicate invoice prevented for this sales order.");
    }
    throw error;
  }
}

export async function voidSalesInvoice(id, reason, actorId) {
  const prisma = getPrisma();
  const trimmedReason = reason?.trim();
  if (!trimmedReason) {
    throw createHttpError(400, "Void reason is required.");
  }

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT "id" FROM "sales_invoices" WHERE "id" = ${id}::uuid FOR UPDATE
    `;

    const existing = await tx.salesInvoice.findUnique({ where: { id } });
    if (!existing) {
      throw createHttpError(404, "Sales invoice not found.");
    }
    if (existing.status === "VOID") {
      throw createHttpError(409, "Sales invoice is already voided.");
    }
    if (Number(existing.amountPaid) > 0) {
      throw createHttpError(
        409,
        "Cannot void a sales invoice with recorded payments. Reverse active payments first."
      );
    }

    const updated = await tx.salesInvoice.update({
      where: { id },
      data: {
        status: "VOID",
        voidReason: trimmedReason,
        voidedAt: new Date(),
        voidedById: actorId,
      },
      include: SALES_INVOICE_INCLUDE,
    });

    await recordAuditLog(tx, {
      actorId,
      action: "SALES_INVOICE_VOIDED",
      entityType: "SalesInvoice",
      entityId: id,
      beforeData: { status: existing.status },
      afterData: { status: updated.status, voidReason: trimmedReason },
    });

    return updated;
  });
}
