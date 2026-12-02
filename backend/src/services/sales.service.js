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

const SALES_ORDER_INCLUDE = {
  customer: { select: { id: true, name: true, isActive: true } },
  items: {
    include: {
      product: { select: { id: true, sku: true, name: true, unit: true, isActive: true } },
      warehouse: { select: { id: true, name: true, isActive: true } },
      reservation: true,
    },
  },
};

function sortItemsDeterministically(items) {
  return [...items].sort((a, b) => {
    const pCmp = a.productId.localeCompare(b.productId);
    return pCmp !== 0 ? pCmp : a.warehouseId.localeCompare(b.warehouseId);
  });
}

async function validateAndPrepareLines(tx, customerId, items) {
  const customer = await tx.customer.findUnique({ where: { id: customerId } });
  if (!customer) {
    throw createHttpError(404, "Customer not found.");
  }
  if (!customer.isActive) {
    throw createHttpError(400, "Cannot assign an inactive customer to a sales order.");
  }

  const seenPairs = new Set();
  for (const item of items) {
    const key = `${item.productId}:${item.warehouseId}`;
    if (seenPairs.has(key)) {
      throw createHttpError(400, "Duplicate product and warehouse combination in sales order.");
    }
    seenPairs.add(key);
  }

  const productIds = [...new Set(items.map((i) => i.productId))];
  const warehouseIds = [...new Set(items.map((i) => i.warehouseId))];

  const [products, warehouses] = await Promise.all([
    tx.product.findMany({ where: { id: { in: productIds } } }),
    tx.warehouse.findMany({ where: { id: { in: warehouseIds } } }),
  ]);

  const productMap = new Map(products.map((p) => [p.id, p]));
  const warehouseMap = new Map(warehouses.map((w) => [w.id, w]));

  let total = new Decimal(0);
  const preparedItems = items.map((item) => {
    const product = productMap.get(item.productId);
    if (!product) throw createHttpError(404, `Product ${item.productId} not found.`);
    if (!product.isActive) throw createHttpError(400, `Product "${product.name}" is inactive.`);

    const warehouse = warehouseMap.get(item.warehouseId);
    if (!warehouse) throw createHttpError(404, `Warehouse ${item.warehouseId} not found.`);
    if (!warehouse.isActive) throw createHttpError(400, `Warehouse "${warehouse.name}" is inactive.`);

    const qty = new Decimal(item.quantity);
    const unitPrice = new Decimal(item.unitPrice);
    if (qty.lte(0)) throw createHttpError(400, "Quantity must be greater than zero.");
    if (unitPrice.lt(0)) throw createHttpError(400, "Unit price cannot be negative.");

    total = total.plus(qty.mul(unitPrice));
    return {
      productId: item.productId,
      warehouseId: item.warehouseId,
      quantity: qty,
      unitPrice,
    };
  });

  return { total, preparedItems };
}

export async function listSalesOrders({
  page = 1,
  limit = 10,
  search,
  status,
  customerId,
  sort = "orderDate DESC",
} = {}) {
  const prisma = getPrisma();
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 10));
  const skip = (pageNum - 1) * limitNum;

  const where = {
    ...(status ? { status } : {}),
    ...(customerId ? { customerId } : {}),
    ...(search && search.trim()
      ? {
          customer: { name: { contains: search.trim(), mode: "insensitive" } },
        }
      : {}),
  };

  const [total, items] = await Promise.all([
    prisma.salesOrder.count({ where }),
    prisma.salesOrder.findMany({
      where,
      skip,
      take: limitNum,
      orderBy: buildOrderBy(sort),
      include: SALES_ORDER_INCLUDE,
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

export async function getSalesOrderById(id) {
  const prisma = getPrisma();
  const order = await prisma.salesOrder.findUnique({
    where: { id },
    include: SALES_ORDER_INCLUDE,
  });
  if (!order) {
    throw createHttpError(404, "Sales order not found.");
  }
  return order;
}

export async function createSalesOrder({ customerId, items }, actorId) {
  const prisma = getPrisma();
  return prisma.$transaction(async (tx) => {
    const { total, preparedItems } = await validateAndPrepareLines(tx, customerId, items);

    const created = await tx.salesOrder.create({
      data: {
        customerId,
        createdById: actorId,
        status: "DRAFT",
        total,
        items: {
          create: preparedItems,
        },
      },
      include: SALES_ORDER_INCLUDE,
    });

    await recordAuditLog(tx, {
      actorId,
      action: "SALES_ORDER_CREATED",
      entityType: "SalesOrder",
      entityId: created.id,
      afterData: { status: created.status, total: created.total.toString(), customerId },
    });

    return created;
  });
}

export async function updateSalesOrder(id, { customerId, items }, actorId) {
  const prisma = getPrisma();
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT "id" FROM "sales_orders" WHERE "id" = ${id}::uuid FOR UPDATE
    `;

    const existing = await tx.salesOrder.findUnique({ where: { id } });
    if (!existing) {
      throw createHttpError(404, "Sales order not found.");
    }
    if (existing.status !== "DRAFT") {
      throw createHttpError(409, "Only DRAFT sales orders can be edited.");
    }

    const { total, preparedItems } = await validateAndPrepareLines(tx, customerId, items);

    await tx.salesOrderItem.deleteMany({ where: { salesOrderId: id } });
    const updated = await tx.salesOrder.update({
      where: { id },
      data: {
        customerId,
        total,
        items: {
          create: preparedItems,
        },
      },
      include: SALES_ORDER_INCLUDE,
    });

    await recordAuditLog(tx, {
      actorId,
      action: "SALES_ORDER_UPDATED",
      entityType: "SalesOrder",
      entityId: id,
      beforeData: { total: existing.total.toString(), customerId: existing.customerId },
      afterData: { total: updated.total.toString(), customerId },
    });

    return updated;
  });
}

export async function confirmSalesOrder(id, actorId) {
  const prisma = getPrisma();
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT "id" FROM "sales_orders" WHERE "id" = ${id}::uuid FOR UPDATE
    `;

    const order = await tx.salesOrder.findUnique({
      where: { id },
      include: SALES_ORDER_INCLUDE,
    });

    if (!order) {
      throw createHttpError(404, "Sales order not found.");
    }
    if (order.status !== "DRAFT") {
      throw createHttpError(409, "Only DRAFT sales orders can be confirmed.");
    }
    if (!order.customer?.isActive) {
      throw createHttpError(400, "Cannot confirm a sales order for an inactive customer.");
    }
    if (order.items.length === 0) {
      throw createHttpError(400, "Cannot confirm a sales order with no line items.");
    }

    const sortedItems = sortItemsDeterministically(order.items);

    for (const item of sortedItems) {
      if (!item.product?.isActive) {
        throw createHttpError(400, `Product "${item.product?.name}" is inactive.`);
      }
      if (!item.warehouse?.isActive) {
        throw createHttpError(400, `Warehouse "${item.warehouse?.name}" is inactive.`);
      }

      const balance = await lockBalance(tx, item.productId, item.warehouseId);
      const available = balance.onHand.minus(balance.reserved);

      if (item.quantity.gt(available)) {
        throw createHttpError(
          409,
          `Insufficient available stock for "${item.product.name}" in "${item.warehouse.name}": requested ${item.quantity.toFixed(3)}, available ${available.toFixed(3)}.`,
          "INSUFFICIENT_STOCK"
        );
      }

      await tx.stockBalance.update({
        where: { id: balance.id },
        data: {
          reserved: balance.reserved.plus(item.quantity),
        },
      });

      await tx.stockReservation.create({
        data: {
          salesOrderItemId: item.id,
          productId: item.productId,
          warehouseId: item.warehouseId,
          quantity: item.quantity,
          status: "ACTIVE",
        },
      });

      await tx.stockMovement.create({
        data: {
          productId: item.productId,
          warehouseId: item.warehouseId,
          actorId,
          type: "RESERVATION",
          quantity: item.quantity,
          sourceType: "SALES_ORDER",
          sourceId: order.id,
          salesOrderItemId: item.id,
          notes: `Stock reserved for sales order ${order.id}`,
        },
      });
    }

    const updated = await tx.salesOrder.update({
      where: { id },
      data: { status: "CONFIRMED" },
      include: SALES_ORDER_INCLUDE,
    });

    await recordAuditLog(tx, {
      actorId,
      action: "SALES_ORDER_CONFIRMED",
      entityType: "SalesOrder",
      entityId: id,
      beforeData: { status: "DRAFT" },
      afterData: { status: "CONFIRMED" },
    });

    return updated;
  });
}

export async function cancelSalesOrder(id, actorId) {
  const prisma = getPrisma();
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT "id" FROM "sales_orders" WHERE "id" = ${id}::uuid FOR UPDATE
    `;

    const order = await tx.salesOrder.findUnique({
      where: { id },
      include: SALES_ORDER_INCLUDE,
    });

    if (!order) {
      throw createHttpError(404, "Sales order not found.");
    }
    if (order.status === "FULFILLED") {
      throw createHttpError(409, "Fulfilled sales orders cannot be cancelled.");
    }
    if (order.status === "CANCELLED") {
      throw createHttpError(409, "Sales order is already cancelled.");
    }

    if (order.status === "CONFIRMED") {
      const sortedItems = sortItemsDeterministically(order.items);
      for (const item of sortedItems) {
        if (item.reservation && item.reservation.status === "ACTIVE") {
          const balance = await lockBalance(tx, item.productId, item.warehouseId);
          const nextReserved = balance.reserved.minus(item.reservation.quantity);
          await tx.stockBalance.update({
            where: { id: balance.id },
            data: {
              reserved: nextReserved.lt(0) ? new Decimal(0) : nextReserved,
            },
          });

          await tx.stockReservation.update({
            where: { id: item.reservation.id },
            data: { status: "RELEASED" },
          });

          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              warehouseId: item.warehouseId,
              actorId,
              type: "RESERVATION_RELEASE",
              quantity: item.reservation.quantity,
              sourceType: "SALES_ORDER",
              sourceId: order.id,
              salesOrderItemId: item.id,
              notes: `Reservation released on cancellation of sales order ${order.id}`,
            },
          });
        }
      }
    }

    const updated = await tx.salesOrder.update({
      where: { id },
      data: { status: "CANCELLED" },
      include: SALES_ORDER_INCLUDE,
    });

    await recordAuditLog(tx, {
      actorId,
      action: "SALES_ORDER_CANCELLED",
      entityType: "SalesOrder",
      entityId: id,
      beforeData: { status: order.status },
      afterData: { status: "CANCELLED" },
    });

    return updated;
  });
}

export async function fulfillSalesOrder(id, actorId, idempotencyKey = null) {
  const prisma = getPrisma();
  const requestHash = computeRequestHash({ salesOrderId: id, action: "FULFILL" });
  let ownerToken = null;

  if (idempotencyKey) {
    const claim = await claimIdempotencyKey({
      actorId,
      operation: "SALES_FULFILLMENT",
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
        SELECT "id" FROM "sales_orders" WHERE "id" = ${id}::uuid FOR UPDATE
      `;

      const order = await tx.salesOrder.findUnique({
        where: { id },
        include: SALES_ORDER_INCLUDE,
      });

      if (!order) {
        throw createHttpError(404, "Sales order not found.");
      }
      if (order.status === "FULFILLED") {
        throw createHttpError(409, "Duplicate fulfillment prevented: sales order is already fulfilled.");
      }
      if (order.status !== "CONFIRMED") {
        throw createHttpError(409, "Only CONFIRMED sales orders can be fulfilled.");
      }

      const sortedItems = sortItemsDeterministically(order.items);
      for (const item of sortedItems) {
        if (!item.reservation || item.reservation.status !== "ACTIVE") {
          throw createHttpError(
            409,
            `Active stock reservation missing for item ${item.id}.`
          );
        }

        const balance = await lockBalance(tx, item.productId, item.warehouseId);
        const qty = item.reservation.quantity;

        if (balance.onHand.lt(qty) || balance.reserved.lt(qty)) {
          throw createHttpError(
            409,
            `Stock balance inconsistency detected for "${item.product?.name}".`
          );
        }

        await tx.stockBalance.update({
          where: { id: balance.id },
          data: {
            onHand: balance.onHand.minus(qty),
            reserved: balance.reserved.minus(qty),
          },
        });

        await tx.stockReservation.update({
          where: { id: item.reservation.id },
          data: { status: "CONSUMED" },
        });

        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            warehouseId: item.warehouseId,
            actorId,
            type: "SHIPMENT",
            quantity: qty,
            sourceType: "SALES_ORDER",
            sourceId: order.id,
            salesOrderItemId: item.id,
            notes: `Atomic fulfillment for sales order ${order.id}`,
          },
        });
      }

      const updated = await tx.salesOrder.update({
        where: { id },
        data: { status: "FULFILLED" },
        include: SALES_ORDER_INCLUDE,
      });

      await recordAuditLog(tx, {
        actorId,
        action: "SALES_ORDER_FULFILLED",
        entityType: "SalesOrder",
        entityId: id,
        beforeData: { status: "CONFIRMED" },
        afterData: { status: "FULFILLED" },
      });

      if (idempotencyKey && ownerToken) {
        await completeIdempotencyKey(tx, {
          actorId,
          operation: "SALES_FULFILLMENT",
          idempotencyKey,
          ownerToken,
          status: "COMPLETED",
          responseCode: 200,
          responseBody: JSON.parse(JSON.stringify(updated)),
        });
      }

      return updated;
    });

    return result;
  } catch (err) {
    if (idempotencyKey && ownerToken) {
      await prisma.idempotencyKey.updateMany({
        where: {
          actorId,
          operation: "SALES_FULFILLMENT",
          key: idempotencyKey,
          ownerToken,
        },
        data: { status: "FAILED", ownerToken: null, leaseExpiresAt: null },
      });
    }
    throw err;
  }
}
