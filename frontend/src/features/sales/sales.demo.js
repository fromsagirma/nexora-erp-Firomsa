import { inventoryWorkflowDemo } from "../inventory/inventory-workflow.demo.js";
import { customersDemo } from "../customers/customers.demo.js";

/**
 * In-memory Demo Mode store for Sales Orders, Stock Reservations, and Atomic Fulfillment.
 * Mirrors Prisma SalesOrder, SalesOrderItem, and StockReservation models.
 */
let demoSalesOrders = [
  {
    id: "88888888-8888-4888-8888-888888888801",
    orderNumber: "SO-2026-001",
    customerId: "77777777-7777-4777-8777-777777777701",
    customerName: "Horizon Retail Group",
    status: "CONFIRMED",
    orderDate: "2026-11-29T10:30:00.000Z",
    total: "920.00",
    items: [
      {
        id: "99999999-9999-4999-8999-999999999801",
        productId: "11111111-1111-4111-8111-111111111101",
        productName: "Industrial Barcode Scanner",
        productSku: "SKU-1001",
        warehouseId: "22222222-2222-4222-8222-222222222201",
        warehouseName: "Central Distribution Hub",
        warehouseCode: "WH-CEN",
        quantity: "4.000",
        unitPrice: "180.00",
        reservation: {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01",
          quantity: "4.000",
          status: "ACTIVE",
        },
      },
      {
        id: "99999999-9999-4999-8999-999999999802",
        productId: "11111111-1111-4111-8111-111111111102",
        productName: "Thermal Shipping Labels (Roll)",
        productSku: "SKU-1002",
        warehouseId: "22222222-2222-4222-8222-222222222201",
        warehouseName: "Central Distribution Hub",
        warehouseCode: "WH-CEN",
        quantity: "10.000",
        unitPrice: "20.00",
        reservation: {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02",
          quantity: "10.000",
          status: "ACTIVE",
        },
      },
    ],
    createdAt: "2026-11-29T10:30:00.000Z",
    updatedAt: "2026-11-29T10:35:00.000Z",
    isSimulated: true,
  },
  {
    id: "88888888-8888-4888-8888-888888888802",
    orderNumber: "SO-2026-002",
    customerId: "77777777-7777-4777-8777-777777777702",
    customerName: "Crestline Logistics Inc.",
    status: "DRAFT",
    orderDate: "2026-12-01T09:15:00.000Z",
    total: "640.00",
    items: [
      {
        id: "99999999-9999-4999-8999-999999999803",
        productId: "11111111-1111-4111-8111-111111111103",
        productName: "Heavy-Duty Pallet Wrap",
        productSku: "SKU-1003",
        warehouseId: "22222222-2222-4222-8222-222222222201",
        warehouseName: "Central Distribution Hub",
        warehouseCode: "WH-CEN",
        quantity: "16.000",
        unitPrice: "40.00",
        reservation: null,
      },
    ],
    createdAt: "2026-12-01T09:15:00.000Z",
    updatedAt: "2026-12-01T09:15:00.000Z",
    isSimulated: true,
  },
  {
    id: "88888888-8888-4888-8888-888888888803",
    orderNumber: "SO-2026-003",
    customerId: "77777777-7777-4777-8777-777777777703",
    customerName: "Bluewater Distribution",
    status: "FULFILLED",
    orderDate: "2026-11-24T14:00:00.000Z",
    fulfilledAt: "2026-11-25T16:20:00.000Z",
    total: "540.00",
    items: [
      {
        id: "99999999-9999-4999-8999-999999999804",
        productId: "11111111-1111-4111-8111-111111111101",
        productName: "Industrial Barcode Scanner",
        productSku: "SKU-1001",
        warehouseId: "22222222-2222-4222-8222-222222222202",
        warehouseName: "East Coast Annex",
        warehouseCode: "WH-EST",
        quantity: "3.000",
        unitPrice: "180.00",
        reservation: {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03",
          quantity: "3.000",
          status: "CONSUMED",
        },
      },
    ],
    createdAt: "2026-11-24T14:00:00.000Z",
    updatedAt: "2026-11-25T16:20:00.000Z",
    isSimulated: true,
  },
];

// Local delta overrides for Demo Mode fulfillment/reservation adjustments
const balanceDeltaByKey = new Map();

function balanceKey(productId, warehouseId) {
  return `${productId}:${warehouseId}`;
}

async function computeDemoBalances() {
  const balancesRes = await inventoryWorkflowDemo.getBalances();
  const baseBalances = balancesRes?.data?.items ?? [];
  const activeReservationsByKey = new Map();

  for (const order of demoSalesOrders) {
    if (order.status !== "CONFIRMED") continue;
    for (const item of order.items) {
      if (item.reservation?.status === "ACTIVE") {
        const key = balanceKey(item.productId, item.warehouseId);
        activeReservationsByKey.set(
          key,
          (activeReservationsByKey.get(key) ?? 0) + Number(item.reservation.quantity)
        );
      }
    }
  }

  return baseBalances.map((b) => {
    const key = balanceKey(b.productId, b.warehouseId);
    const onHandDelta = balanceDeltaByKey.get(key) ?? 0;
    const onHand = Math.max(0, Number(b.onHand) + onHandDelta);
    const reserved = activeReservationsByKey.get(key) ?? Number(b.reserved ?? 0);
    const available = Math.max(0, onHand - reserved);
    return {
      ...b,
      onHand: onHand.toFixed(3),
      reserved: reserved.toFixed(3),
      available: available.toFixed(3),
    };
  });
}

async function hydrateItems(rawItems) {
  const [productsRes, warehousesRes] = await Promise.all([
    inventoryWorkflowDemo.getProducts(),
    inventoryWorkflowDemo.getWarehouses(),
  ]);
  const products = productsRes?.data?.items ?? [];
  const warehouses = warehousesRes?.data?.items ?? [];
  const productMap = new Map(products.map((p) => [p.id, p]));
  const warehouseMap = new Map(warehouses.map((w) => [w.id, w]));

  return rawItems.map((item) => {
    const product = productMap.get(item.productId);
    const warehouse = warehouseMap.get(item.warehouseId);
    return {
      id: item.id || crypto.randomUUID(),
      productId: item.productId,
      productName: product?.name || "Unknown Product",
      productSku: product?.sku || "—",
      warehouseId: item.warehouseId,
      warehouseName: warehouse?.name || "Unknown Warehouse",
      warehouseCode: warehouse?.code || "—",
      quantity: Number(item.quantity).toFixed(3),
      unitPrice: Number(item.unitPrice).toFixed(2),
      reservation: item.reservation ?? null,
    };
  });
}

function computeOrderTotal(items) {
  const sum = items.reduce(
    (acc, item) => acc + Number(item.quantity) * Number(item.unitPrice),
    0
  );
  return sum.toFixed(2);
}

export const salesDemo = {
  getInventoryAvailability: async () => {
    const [items, productsRes, warehousesRes] = await Promise.all([
      computeDemoBalances(),
      inventoryWorkflowDemo.getProducts(),
      inventoryWorkflowDemo.getWarehouses(),
    ]);
    return {
      data: {
        items,
        products: productsRes?.data?.items ?? [],
        warehouses: warehousesRes?.data?.items ?? [],
      },
    };
  },

  listSalesOrders: async ({
    page = 1,
    limit = 10,
    search = "",
    status = "all",
    sort = "orderDate DESC",
  } = {}) => {
    let filtered = [...demoSalesOrders];

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      filtered = filtered.filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q)
      );
    }

    if (status && status !== "all") {
      filtered = filtered.filter((o) => o.status === status);
    }

    filtered.sort((a, b) => {
      if (sort === "orderDate ASC") return a.orderDate.localeCompare(b.orderDate);
      if (sort === "total DESC") return Number(b.total) - Number(a.total);
      if (sort === "total ASC") return Number(a.total) - Number(b.total);
      return b.orderDate.localeCompare(a.orderDate);
    });

    const total = filtered.length;
    const pages = Math.max(1, Math.ceil(total / limit));
    const start = (page - 1) * limit;
    const items = filtered.slice(start, start + limit);

    return {
      data: { items, total, page, pages, limit },
    };
  },

  getSalesOrderById: async (id) => {
    const order = demoSalesOrders.find((o) => o.id === id);
    if (!order) {
      throw { status: 404, message: "Simulated sales order not found." };
    }
    return { data: order };
  },

  createSalesOrder: async (payload) => {
    const customers = customersDemo.getCustomersSnapshot();
    const customer = customers.find((c) => c.id === payload.customerId);
    if (!customer) {
      throw { status: 404, message: "Selected customer not found." };
    }
    if (!customer.isActive) {
      throw { status: 400, message: "Cannot create a sales order for an inactive customer." };
    }

    const hydratedItems = await hydrateItems(payload.items);
    const now = new Date().toISOString();
    const nextNum = String(demoSalesOrders.length + 1).padStart(3, "0");

    const created = {
      id: crypto.randomUUID(),
      orderNumber: `SO-2026-${nextNum}`,
      customerId: customer.id,
      customerName: customer.name,
      status: "DRAFT",
      orderDate: now,
      total: computeOrderTotal(hydratedItems),
      items: hydratedItems,
      createdAt: now,
      updatedAt: now,
      isSimulated: true,
    };

    demoSalesOrders = [created, ...demoSalesOrders];
    return {
      success: true,
      message: `Simulated draft order ${created.orderNumber} created in Demo Mode.`,
      data: created,
    };
  },

  updateSalesOrder: async (id, payload) => {
    const existing = demoSalesOrders.find((o) => o.id === id);
    if (!existing) {
      throw { status: 404, message: "Simulated sales order not found." };
    }
    if (existing.status !== "DRAFT") {
      throw { status: 409, message: "Only DRAFT sales orders can be edited." };
    }

    const customers = customersDemo.getCustomersSnapshot();
    const customer = customers.find((c) => c.id === payload.customerId);
    if (!customer) {
      throw { status: 404, message: "Selected customer not found." };
    }
    if (!customer.isActive) {
      throw { status: 400, message: "Cannot assign an inactive customer." };
    }

    const hydratedItems = await hydrateItems(payload.items);
    const updated = {
      ...existing,
      customerId: customer.id,
      customerName: customer.name,
      total: computeOrderTotal(hydratedItems),
      items: hydratedItems,
      updatedAt: new Date().toISOString(),
    };

    demoSalesOrders = demoSalesOrders.map((o) => (o.id === id ? updated : o));
    return {
      success: true,
      message: `Simulated draft order ${updated.orderNumber} updated in Demo Mode.`,
      data: updated,
    };
  },

  confirmSalesOrder: async (id) => {
    const existing = demoSalesOrders.find((o) => o.id === id);
    if (!existing) {
      throw { status: 404, message: "Simulated sales order not found." };
    }
    if (existing.status !== "DRAFT") {
      throw { status: 409, message: "Only DRAFT sales orders can be confirmed." };
    }

    const balances = await computeDemoBalances();
    const balanceMap = new Map(
      balances.map((b) => [balanceKey(b.productId, b.warehouseId), b])
    );

    const shortfalls = [];
    for (const item of existing.items) {
      const bal = balanceMap.get(balanceKey(item.productId, item.warehouseId));
      const available = Number(bal?.available ?? 0);
      const requested = Number(item.quantity);
      if (requested > available) {
        shortfalls.push(
          `${item.productName} (${item.warehouseCode}): requested ${requested.toFixed(3)}, available ${available.toFixed(3)}`
        );
      }
    }

    if (shortfalls.length > 0) {
      throw {
        status: 409,
        message: `Insufficient available stock to confirm order: ${shortfalls.join("; ")}`,
      };
    }

    const updated = {
      ...existing,
      status: "CONFIRMED",
      items: existing.items.map((item) => ({
        ...item,
        reservation: {
          id: crypto.randomUUID(),
          quantity: item.quantity,
          status: "ACTIVE",
        },
      })),
      updatedAt: new Date().toISOString(),
    };

    demoSalesOrders = demoSalesOrders.map((o) => (o.id === id ? updated : o));
    return {
      success: true,
      message: `Order ${updated.orderNumber} confirmed and stock reserved in Demo Mode.`,
      data: updated,
    };
  },

  fulfillSalesOrder: async (id) => {
    const existing = demoSalesOrders.find((o) => o.id === id);
    if (!existing) {
      throw { status: 404, message: "Simulated sales order not found." };
    }
    if (existing.status === "FULFILLED") {
      throw { status: 409, message: "Duplicate fulfillment prevented: order is already fulfilled." };
    }
    if (existing.status !== "CONFIRMED") {
      throw { status: 409, message: "Only CONFIRMED sales orders can be fulfilled." };
    }

    for (const item of existing.items) {
      const key = balanceKey(item.productId, item.warehouseId);
      const prevDelta = balanceDeltaByKey.get(key) ?? 0;
      balanceDeltaByKey.set(key, prevDelta - Number(item.quantity));
    }

    const now = new Date().toISOString();
    const updated = {
      ...existing,
      status: "FULFILLED",
      fulfilledAt: now,
      items: existing.items.map((item) => ({
        ...item,
        reservation: item.reservation
          ? { ...item.reservation, status: "CONSUMED" }
          : null,
      })),
      updatedAt: now,
    };

    demoSalesOrders = demoSalesOrders.map((o) => (o.id === id ? updated : o));
    return {
      success: true,
      message: `Order ${updated.orderNumber} fulfilled atomically and reserved stock consumed in Demo Mode.`,
      data: updated,
    };
  },

  cancelSalesOrder: async (id) => {
    const existing = demoSalesOrders.find((o) => o.id === id);
    if (!existing) {
      throw { status: 404, message: "Simulated sales order not found." };
    }
    if (existing.status === "FULFILLED") {
      throw { status: 409, message: "Fulfilled sales orders cannot be cancelled." };
    }
    if (existing.status === "CANCELLED") {
      throw { status: 409, message: "Sales order is already cancelled." };
    }

    const updated = {
      ...existing,
      status: "CANCELLED",
      items: existing.items.map((item) => ({
        ...item,
        reservation: item.reservation
          ? { ...item.reservation, status: "RELEASED" }
          : null,
      })),
      updatedAt: new Date().toISOString(),
    };

    demoSalesOrders = demoSalesOrders.map((o) => (o.id === id ? updated : o));
    return {
      success: true,
      message:
        existing.status === "CONFIRMED"
          ? `Order ${updated.orderNumber} cancelled and active stock reservations released in Demo Mode.`
          : `Draft order ${updated.orderNumber} cancelled in Demo Mode.`,
      data: updated,
    };
  },
};
