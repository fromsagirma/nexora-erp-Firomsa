import { Prisma } from "@prisma/client";
import {
  claimIdempotencyKey,
  completeIdempotencyKey,
  computeRequestHash,
  getPrisma,
  lockBalance,
} from "./inventory.service.js";
import { recordAuditLog } from "./audit.service.js";

const Decimal = Prisma.Decimal;

function createHttpError(status, message, code) {
  const err = new Error(message);
  err.status = status;
  if (code) err.code = code;
  return err;
}

function buildOrderBy(sort = "orderDate DESC") {
  const parts = (sort || "orderDate DESC").trim().split(/\s+/);
  const field = parts[0] || "orderDate";
  const dir = (parts[1] || "DESC").toLowerCase();
  const allowedFields = ["orderDate", "createdAt", "total", "status"];
  if (!allowedFields.includes(field) || !["asc", "desc"].includes(dir)) {
    throw createHttpError(400, `Unsupported sort parameter: ${sort}`);
  }
  return [{ [field]: dir }, { id: "asc" }];
}

function enrichPoItems(items = []) {
  return items.map((item) => {
    const received = (item.receiptItems ?? []).reduce(
      (sum, ri) => sum.plus(ri.quantityReceived),
      new Decimal(0)
    );
    const outstanding = Decimal.max(new Decimal(0), item.quantityOrdered.minus(received));
    return {
      ...item,
      quantityReceived: received.toFixed(3),
      quantityOutstanding: outstanding.toFixed(3),
    };
  });
}

export async function listPurchaseOrders({
  page = 1,
  limit = 10,
  search,
  status,
  supplierId,
  sort = "orderDate DESC",
} = {}) {
  const prisma = getPrisma();
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 10));
  const skip = (pageNum - 1) * limitNum;

  const where = {
    ...(status ? { status } : {}),
    ...(supplierId ? { supplierId } : {}),
    ...(search && search.trim()
      ? {
          OR: [
            { supplier: { name: { contains: search.trim(), mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const [total, rawItems] = await Promise.all([
    prisma.purchaseOrder.count({ where }),
    prisma.purchaseOrder.findMany({
      where,
      skip,
      take: limitNum,
      orderBy: buildOrderBy(sort),
      include: {
        supplier: { select: { id: true, name: true, isActive: true } },
        items: {
          include: {
            product: { select: { id: true, sku: true, name: true, unit: true } },
            receiptItems: {
              where: { purchaseReceipt: { status: "COMPLETED" } },
              select: { quantityReceived: true },
            },
          },
        },
      },
    }),
  ]);

  const items = rawItems.map((order) => ({
    ...order,
    items: enrichPoItems(order.items),
  }));

  return {
    items,
    total,
    page: pageNum,
    pages: Math.max(1, Math.ceil(total / limitNum)),
    limit: limitNum,
  };
}

export async function getPurchaseOrderById(id) {
  const prisma = getPrisma();
  const order = await prisma.purchaseOrder.findUnique({
    where: { id },
    include: {
      supplier: { select: { id: true, name: true, isActive: true } },
      items: {
        include: {
          product: { select: { id: true, sku: true, name: true, unit: true } },
          receiptItems: {
            where: { purchaseReceipt: { status: "COMPLETED" } },
            select: { quantityReceived: true },
          },
        },
      },
      receipts: {
        orderBy: { receiptDate: "desc" },
        include: {
          warehouse: { select: { id: true, name: true } },
          items: true,
        },
      },
    },
  });

  if (!order) {
    throw createHttpError(404, "Purchase order not found.");
  }
  return {
    ...order,
    items: enrichPoItems(order.items),
  };
}

export async function createPurchaseOrder({ supplierId, status = "ORDERED", items }, actorId) {
  const prisma = getPrisma();

  if (!["DRAFT", "ORDERED"].includes(status)) {
    throw createHttpError(400, "Initial purchase order status must be DRAFT or ORDERED.");
  }

  const supplier = await prisma.supplier.findUnique({ where: { id: supplierId } });
  if (!supplier) {
    throw createHttpError(404, "Supplier not found.");
  }
  if (!supplier.isActive) {
    throw createHttpError(400, "Cannot create a purchase order for an inactive supplier.");
  }

  const productIds = items.map((i) => i.productId);
  if (new Set(productIds).size !== productIds.length) {
    throw createHttpError(400, "Duplicate product lines are not allowed in one purchase order.");
  }

  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, isActive: true, name: true },
  });
  const productMap = new Map(products.map((p) => [p.id, p]));

  let total = new Decimal(0);
  const preparedItems = items.map((item) => {
    const product = productMap.get(item.productId);
    if (!product) {
      throw createHttpError(404, `Product ${item.productId} not found.`);
    }
    if (!product.isActive) {
      throw createHttpError(400, `Product "${product.name}" is inactive.`);
    }
    const qty = new Decimal(item.quantityOrdered);
    const cost = new Decimal(item.unitCost);
    if (qty.lte(0)) {
      throw createHttpError(400, "Ordered quantity must be greater than zero.");
    }
    if (cost.lt(0)) {
      throw createHttpError(400, "Unit cost cannot be negative.");
    }
    total = total.plus(qty.mul(cost));
    return {
      productId: item.productId,
      quantityOrdered: qty,
      unitCost: cost,
    };
  });

  return prisma.$transaction(async (tx) => {
    const created = await tx.purchaseOrder.create({
      data: {
        supplierId,
        createdById: actorId,
        status,
        total,
        items: {
          create: preparedItems,
        },
      },
      include: {
        supplier: { select: { id: true, name: true } },
        items: {
          include: {
            product: { select: { id: true, sku: true, name: true } },
          },
        },
      },
    });

    await recordAuditLog(tx, {
      actorId,
      action: "PURCHASE_ORDER_CREATED",
      entityType: "PurchaseOrder",
      entityId: created.id,
      afterData: { status: created.status, total: created.total.toString(), supplierId },
    });

    return created;
  });
}

export async function updatePurchaseOrderStatus(id, nextStatus, actorId) {
  const prisma = getPrisma();
  const existing = await prisma.purchaseOrder.findUnique({ where: { id } });
  if (!existing) {
    throw createHttpError(404, "Purchase order not found.");
  }

  const allowed =
    (existing.status === "DRAFT" && (nextStatus === "ORDERED" || nextStatus === "CANCELLED")) ||
    (existing.status === "ORDERED" && nextStatus === "CANCELLED");

  if (!allowed) {
    throw createHttpError(
      409,
      `Cannot transition purchase order from ${existing.status} to ${nextStatus}.`
    );
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.purchaseOrder.update({
      where: { id },
      data: { status: nextStatus },
    });

    await recordAuditLog(tx, {
      actorId,
      action: "PURCHASE_ORDER_STATUS_UPDATED",
      entityType: "PurchaseOrder",
      entityId: id,
      beforeData: { status: existing.status },
      afterData: { status: nextStatus },
    });

    return updated;
  });
}

export async function listPurchaseReceipts({ page = 1, limit = 10, purchaseOrderId } = {}) {
  const prisma = getPrisma();
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 10));
  const skip = (pageNum - 1) * limitNum;

  const where = {
    ...(purchaseOrderId ? { purchaseOrderId } : {}),
  };

  const [total, items] = await Promise.all([
    prisma.purchaseReceipt.count({ where }),
    prisma.purchaseReceipt.findMany({
      where,
      skip,
      take: limitNum,
      orderBy: [{ receiptDate: "desc" }, { id: "asc" }],
      include: {
        warehouse: { select: { id: true, name: true } },
        purchaseOrder: {
          select: {
            id: true,
            status: true,
            supplier: { select: { id: true, name: true } },
          },
        },
        items: {
          include: {
            purchaseOrderItem: {
              include: {
                product: { select: { id: true, sku: true, name: true } },
              },
            },
          },
        },
      },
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

export async function createPurchaseReceipt({
  purchaseOrderId,
  warehouseId,
  notes,
  items,
  actorId,
  idempotencyKey = null,
}) {
  const prisma = getPrisma();
  const requestHash = computeRequestHash({ purchaseOrderId, warehouseId, notes: notes || null, items });
  let ownerToken = null;

  if (idempotencyKey) {
    const claim = await claimIdempotencyKey({
      actorId,
      operation: "PURCHASE_RECEIPT",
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
      // Lock the PO row to serialize concurrent receipts
      await tx.$queryRaw`
        SELECT "id" FROM "purchase_orders" WHERE "id" = ${purchaseOrderId}::uuid FOR UPDATE
      `;

      const order = await tx.purchaseOrder.findUnique({
        where: { id: purchaseOrderId },
        include: {
          items: {
            include: {
              receiptItems: {
                where: { purchaseReceipt: { status: "COMPLETED" } },
                select: { quantityReceived: true },
              },
            },
          },
        },
      });

      if (!order) {
        throw createHttpError(404, "Purchase order not found.");
      }
      if (!["ORDERED", "PARTIALLY_RECEIVED"].includes(order.status)) {
        throw createHttpError(
          409,
          `Purchase order with status ${order.status} cannot accept receipts.`
        );
      }

      const warehouse = await tx.warehouse.findUnique({ where: { id: warehouseId } });
      if (!warehouse) {
        throw createHttpError(404, "Warehouse not found.");
      }
      if (!warehouse.isActive) {
        throw createHttpError(400, "Cannot receive goods into an inactive warehouse.");
      }

      const poItemMap = new Map(order.items.map((i) => [i.id, i]));
      const alreadyReceivedByItemId = new Map(
        order.items.map((i) => [
          i.id,
          (i.receiptItems ?? []).reduce(
            (sum, ri) => sum.plus(ri.quantityReceived),
            new Decimal(0)
          ),
        ])
      );
      const seenItemIds = new Set();
      const validLines = [];

      for (const line of items) {
        if (seenItemIds.has(line.purchaseOrderItemId)) {
          throw createHttpError(400, "Duplicate purchase order item in receipt.");
        }
        seenItemIds.add(line.purchaseOrderItemId);

        const poItem = poItemMap.get(line.purchaseOrderItemId);
        if (!poItem) {
          throw createHttpError(404, `Purchase order item ${line.purchaseOrderItemId} not found on this order.`);
        }

        const qty = new Decimal(line.quantityReceived);
        if (qty.lte(0)) {
          throw createHttpError(400, "Received quantity must be greater than zero.");
        }

        const alreadyReceived = alreadyReceivedByItemId.get(poItem.id) ?? new Decimal(0);
        const remaining = poItem.quantityOrdered.minus(alreadyReceived);
        if (qty.gt(remaining)) {
          throw createHttpError(
            400,
            `Over-receiving rejected: received ${qty.toFixed(3)} exceeds remaining ${remaining.toFixed(3)}.`
          );
        }

        validLines.push({ poItem, qty });
      }

      if (validLines.length === 0) {
        throw createHttpError(400, "At least one valid receipt line item is required.");
      }

      // Create receipt record
      const receipt = await tx.purchaseReceipt.create({
        data: {
          purchaseOrderId,
          warehouseId,
          receivedById: actorId,
          notes: notes || null,
          status: "COMPLETED",
          items: {
            create: validLines.map(({ poItem, qty }) => ({
              purchaseOrderItemId: poItem.id,
              quantityReceived: qty,
            })),
          },
        },
        include: {
          items: true,
        },
      });

      const receiptItemByPoItemId = new Map(
        receipt.items.map((ri) => [ri.purchaseOrderItemId, ri])
      );

      // Sort lines by productId for deterministic lockBalance order (deadlock prevention)
      const sortedLines = [...validLines].sort((a, b) =>
        a.poItem.productId.localeCompare(b.poItem.productId)
      );

      const receivedNowByItemId = new Map();
      for (const { poItem, qty } of sortedLines) {
        receivedNowByItemId.set(poItem.id, qty);

        const balance = await lockBalance(tx, poItem.productId, warehouseId);
        await tx.stockBalance.update({
          where: { id: balance.id },
          data: {
            onHand: balance.onHand.plus(qty),
          },
        });

        const receiptItem = receiptItemByPoItemId.get(poItem.id);
        await tx.stockMovement.create({
          data: {
            productId: poItem.productId,
            warehouseId,
            actorId,
            type: "RECEIPT",
            quantity: qty,
            sourceType: "PURCHASE_RECEIPT",
            sourceId: receipt.id,
            purchaseReceiptItemId: receiptItem.id,
            notes: notes || `Goods receipt for PO ${purchaseOrderId}`,
          },
        });
      }

      // Determine new PO status from cumulative completed receipts
      const allReceived = order.items.every((i) => {
        const prev = alreadyReceivedByItemId.get(i.id) ?? new Decimal(0);
        const now = receivedNowByItemId.get(i.id) ?? new Decimal(0);
        return prev.plus(now).gte(i.quantityOrdered);
      });
      const nextOrderStatus = allReceived ? "FULLY_RECEIVED" : "PARTIALLY_RECEIVED";

      const updatedOrder = await tx.purchaseOrder.update({
        where: { id: purchaseOrderId },
        data: { status: nextOrderStatus },
      });

      await recordAuditLog(tx, {
        actorId,
        action: "PURCHASE_RECEIPT_CREATED",
        entityType: "PurchaseReceipt",
        entityId: receipt.id,
        afterData: {
          purchaseOrderId,
          warehouseId,
          orderStatus: nextOrderStatus,
          lineCount: validLines.length,
        },
      });

      const payload = {
        receipt,
        order: updatedOrder,
      };

      if (idempotencyKey && ownerToken) {
        await completeIdempotencyKey(tx, {
          actorId,
          operation: "PURCHASE_RECEIPT",
          idempotencyKey,
          ownerToken,
          status: "COMPLETED",
          responseCode: 201,
          responseBody: JSON.parse(JSON.stringify(payload)),
        });
      }

      return payload;
    });

    return result;
  } catch (err) {
    if (idempotencyKey && ownerToken) {
      await prisma.idempotencyKey.updateMany({
        where: {
          actorId,
          operation: "PURCHASE_RECEIPT",
          key: idempotencyKey,
          ownerToken,
        },
        data: { status: "FAILED", ownerToken: null, leaseExpiresAt: null },
      });
    }
    throw err;
  }
}
