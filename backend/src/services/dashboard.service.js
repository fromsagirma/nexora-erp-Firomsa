import { Prisma } from "@prisma/client";
import { getPrisma } from "./inventory.service.js";

const Decimal = Prisma.Decimal;

export async function getDashboardSummary() {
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
    prisma.supplier.count({ where: { isActive: true } }),
    prisma.customer.count({ where: { isActive: true } }),
    prisma.purchaseOrder.count({
      where: { status: { in: ["ORDERED", "PARTIALLY_RECEIVED"] } },
    }),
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
        product: { select: { reorderLevel: true } },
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

  const lowStockCount = stockBalances.filter((b) => {
    const available = b.onHand.minus(b.reserved);
    return available.lte(b.product.reorderLevel);
  }).length;

  const salesSeries = Array.from(byDayMap.values()).map((entry) => ({
    date: entry.date,
    total: Number(entry.total.toFixed(2)),
    count: entry.count,
  }));

  return {
    productsCount,
    categoriesCount,
    warehousesCount,
    suppliersCount,
    customersCount,
    pendingPurchaseOrders,
    pendingSalesOrders,
    lowStockCount,
    salesTotal: salesTotal.toFixed(2),
    salesSeries,
  };
}
