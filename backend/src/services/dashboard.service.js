import { Prisma } from "@prisma/client";
import { getPrisma } from "./inventory.service.js";

const Decimal = Prisma.Decimal;

export async function getDashboardSummary({ includePurchasingMetrics = true } = {}) {
  const prisma = getPrisma();

  const [
    productsCount,
    categoriesCount,
    warehousesCount,
    suppliersCount,
    customersCount,
    pendingPurchaseOrders,
    pendingSalesOrders,
    salesOrders,
    stockBalances,
  ] = await Promise.all([
    prisma.product.count({ where: { isActive: true } }),
    prisma.category.count(),
    prisma.warehouse.count({ where: { isActive: true } }),
    includePurchasingMetrics
      ? prisma.supplier.count({ where: { isActive: true } })
      : Promise.resolve(null),
    prisma.customer.count({ where: { isActive: true } }),
    includePurchasingMetrics
      ? prisma.purchaseOrder.count({
          where: { status: { in: ["ORDERED", "PARTIALLY_RECEIVED"] } },
        })
      : Promise.resolve(null),
    prisma.salesOrder.count({
      where: { status: { in: ["DRAFT", "CONFIRMED"] } },
    }),
    prisma.salesOrder.findMany({
      where: { status: { in: ["CONFIRMED", "FULFILLED"] } },
      select: { orderDate: true, total: true, status: true },
      orderBy: { orderDate: "asc" },
    }),
    prisma.stockBalance.findMany({
      where: { product: { isActive: true, reorderLevel: { gt: 0 } } },
      select: {
        onHand: true,
        reserved: true,
        product: { select: { id: true, sku: true, name: true, reorderLevel: true } },
        warehouse: { select: { id: true, name: true } },
      },
    }),
  ]);

  let salesTotal = new Decimal(0);
  const byDayMap = new Map();

  for (const so of salesOrders) {
    salesTotal = salesTotal.plus(so.total);
    const day = so.orderDate.toISOString().slice(0, 10);
    const prev = byDayMap.get(day) ?? { date: day, total: new Decimal(0), count: 0 };
    prev.total = prev.total.plus(so.total);
    prev.count += 1;
    byDayMap.set(day, prev);
  }

  const lowStockMatches = stockBalances
    .map((b) => {
      const available = b.onHand.minus(b.reserved);
      return {
        productId: b.product.id,
        productSku: b.product.sku,
        productName: b.product.name,
        warehouseId: b.warehouse.id,
        warehouseName: b.warehouse.name,
        available,
        reorderLevel: b.product.reorderLevel,
      };
    })
    .filter((item) => item.available.lte(item.reorderLevel))
    .sort((a, b) => a.available.comparedTo(b.available));

  const lowStockCount = lowStockMatches.length;
  const lowStockItems = lowStockMatches.slice(0, 5).map((item) => ({
    ...item,
    available: item.available.toFixed(3),
  }));

  const salesSeries = Array.from(byDayMap.values()).map((entry) => ({
    date: entry.date,
    total: Number(entry.total.toFixed(2)),
    count: entry.count,
  }));

  return {
    productsCount,
    categoriesCount,
    warehousesCount,
    ...(includePurchasingMetrics
      ? { suppliersCount, pendingPurchaseOrders }
      : {}),
    customersCount,
    pendingSalesOrders,
    lowStockCount,
    lowStockItems,
    salesTotal: salesTotal.toFixed(2),
    salesSeries,
  };
}
