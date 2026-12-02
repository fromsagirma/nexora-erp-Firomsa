import { getPrisma } from "./inventory.service.js";

function escapeCsvCell(value) {
  const str = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function toCsv(headers, rows) {
  const headerLine = headers.map(escapeCsvCell).join(",");
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(","));
  return [headerLine, ...bodyLines].join("\n");
}

export async function exportSalesCsv({ status, from, to } = {}) {
  const where = {
    ...(status ? { status } : {}),
    ...(from || to
      ? {
          orderDate: {
            ...(from ? { gte: new Date(from) } : {}),
            ...(to ? { lte: new Date(to) } : {}),
          },
        }
      : {}),
  };

  const orders = await getPrisma().salesOrder.findMany({
    where,
    orderBy: [{ orderDate: "desc" }, { id: "asc" }],
    include: {
      customer: { select: { name: true } },
      items: { select: { id: true } },
    },
  });

  const headers = [
    "Order ID",
    "Customer",
    "Status",
    "Order Date",
    "Line Count",
    "Total (USD)",
  ];
  const rows = orders.map((o) => [
    o.id,
    o.customer?.name ?? "",
    o.status,
    o.orderDate.toISOString(),
    o.items.length,
    o.total.toString(),
  ]);

  return toCsv(headers, rows);
}

export async function exportStockCsv({ warehouseId, isActive } = {}) {
  const where = {
    ...(warehouseId ? { warehouseId } : {}),
    ...(typeof isActive === "boolean"
      ? { product: { isActive } }
      : {}),
  };

  const balances = await getPrisma().stockBalance.findMany({
    where,
    orderBy: [{ product: { name: "asc" } }, { warehouse: { name: "asc" } }],
    include: {
      product: { select: { sku: true, name: true, unit: true, isActive: true } },
      warehouse: { select: { name: true, isActive: true } },
    },
  });

  const headers = [
    "SKU",
    "Product Name",
    "Unit",
    "Warehouse",
    "On Hand",
    "Reserved",
    "Available",
    "Updated At",
  ];
  const rows = balances.map((b) => {
    const available = b.onHand.minus(b.reserved);
    return [
      b.product?.sku ?? "",
      b.product?.name ?? "",
      b.product?.unit ?? "",
      b.warehouse?.name ?? "",
      b.onHand.toString(),
      b.reserved.toString(),
      available.toString(),
      b.updatedAt.toISOString(),
    ];
  });

  return toCsv(headers, rows);
}
