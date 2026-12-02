/**
 * Frontend-only simulated fixtures for Demo Mode preview.
 * Never used as a silent fallback when Real API requests fail.
 */

const DEMO_PRODUCTS = [
  { id: "11111111-1111-4111-8111-111111111101", sku: "SKU-1001", name: "Industrial Barcode Scanner", isActive: true },
  { id: "11111111-1111-4111-8111-111111111102", sku: "SKU-1002", name: "Thermal Shipping Labels (Roll)", isActive: true },
  { id: "11111111-1111-4111-8111-111111111103", sku: "SKU-1003", name: "Heavy-Duty Pallet Wrap", isActive: true },
];

const DEMO_WAREHOUSES = [
  { id: "22222222-2222-4222-8222-222222222201", name: "Main Warehouse", location: "Head Office", isActive: true },
  { id: "22222222-2222-4222-8222-222222222202", name: "West Distribution Hub", location: "West Zone", isActive: true },
];

let demoBalances = [
  {
    id: "33333333-3333-4333-8333-333333333301",
    productId: DEMO_PRODUCTS[0].id,
    productName: DEMO_PRODUCTS[0].name,
    productSku: DEMO_PRODUCTS[0].sku,
    warehouseId: DEMO_WAREHOUSES[0].id,
    warehouseName: DEMO_WAREHOUSES[0].name,
    onHand: "45.000",
    reserved: "10.000",
    available: "35.000",
    updatedAt: "2026-12-01T10:00:00.000Z",
    isSimulated: true,
  },
  {
    id: "33333333-3333-4333-8333-333333333302",
    productId: DEMO_PRODUCTS[1].id,
    productName: DEMO_PRODUCTS[1].name,
    productSku: DEMO_PRODUCTS[1].sku,
    warehouseId: DEMO_WAREHOUSES[0].id,
    warehouseName: DEMO_WAREHOUSES[0].name,
    onHand: "120.000",
    reserved: "20.000",
    available: "100.000",
    updatedAt: "2026-12-01T09:30:00.000Z",
    isSimulated: true,
  },
  {
    id: "33333333-3333-4333-8333-333333333303",
    productId: DEMO_PRODUCTS[0].id,
    productName: DEMO_PRODUCTS[0].name,
    productSku: DEMO_PRODUCTS[0].sku,
    warehouseId: DEMO_WAREHOUSES[1].id,
    warehouseName: DEMO_WAREHOUSES[1].name,
    onHand: "18.000",
    reserved: "0.000",
    available: "18.000",
    updatedAt: "2026-12-01T09:00:00.000Z",
    isSimulated: true,
  },
];

let demoAdjustments = [
  {
    id: "44444444-4444-4444-8444-444444444401",
    productId: DEMO_PRODUCTS[0].id,
    productName: DEMO_PRODUCTS[0].name,
    productSku: DEMO_PRODUCTS[0].sku,
    warehouseId: DEMO_WAREHOUSES[0].id,
    warehouseName: DEMO_WAREHOUSES[0].name,
    actorName: "Demo Operator",
    type: "ADJUSTMENT_IN",
    quantity: "5.000",
    notes: "Cycle count reconciliation (Simulated)",
    createdAt: "2026-12-01T08:15:00.000Z",
    isSimulated: true,
  },
];

let demoTransfers = [
  {
    id: "55555555-5555-4555-8555-555555555501",
    productId: DEMO_PRODUCTS[0].id,
    productName: DEMO_PRODUCTS[0].name,
    productSku: DEMO_PRODUCTS[0].sku,
    warehouseId: DEMO_WAREHOUSES[0].id,
    warehouseName: `${DEMO_WAREHOUSES[0].name} → ${DEMO_WAREHOUSES[1].name}`,
    actorName: "Demo Operator",
    type: "TRANSFER_OUT",
    quantity: "6.000",
    notes: "Replenish West Hub (Simulated)",
    status: "Simulated",
    createdAt: "2026-12-01T07:45:00.000Z",
    isSimulated: true,
  },
];

function findOrCreateDemoBalance(productId, warehouseId) {
  let balance = demoBalances.find(
    (b) => b.productId === productId && b.warehouseId === warehouseId
  );
  if (!balance) {
    const product = DEMO_PRODUCTS.find((p) => p.id === productId);
    const warehouse = DEMO_WAREHOUSES.find((w) => w.id === warehouseId);
    balance = {
      id: crypto.randomUUID(),
      productId,
      productName: product?.name ?? "Demo Product",
      productSku: product?.sku ?? "SKU-DEMO",
      warehouseId,
      warehouseName: warehouse?.name ?? "Demo Warehouse",
      onHand: "0.000",
      reserved: "0.000",
      available: "0.000",
      updatedAt: new Date().toISOString(),
      isSimulated: true,
    };
    demoBalances = [balance, ...demoBalances];
  }
  return balance;
}

export const inventoryWorkflowDemo = {
  getProducts: async () => ({
    data: { items: DEMO_PRODUCTS, total: DEMO_PRODUCTS.length, page: 1, pages: 1, limit: 50 },
  }),

  getWarehouses: async () => ({
    data: { items: DEMO_WAREHOUSES, total: DEMO_WAREHOUSES.length, page: 1, pages: 1, limit: 50 },
  }),

  getBalances: async () => ({
    data: { items: [...demoBalances], total: demoBalances.length, page: 1, pages: 1, limit: 50 },
  }),

  listAdjustments: async () => ({
    data: { items: [...demoAdjustments], total: demoAdjustments.length, page: 1, pages: 1, limit: 25 },
  }),

  listTransfers: async () => ({
    data: { items: [...demoTransfers], total: demoTransfers.length, page: 1, pages: 1, limit: 25 },
  }),

  createAdjustment: async ({ productId, warehouseId, quantity, type, notes }) => {
    const qty = Number(quantity);
    const current = findOrCreateDemoBalance(productId, warehouseId);
    const onHand = Number(current.onHand);
    const reserved = Number(current.reserved);
    const available = onHand - reserved;

    if (type === "ADJUSTMENT_OUT" && qty > available) {
      throw {
        status: 400,
        message: "Insufficient available stock (Simulated check).",
      };
    }

    const nextOnHand = type === "ADJUSTMENT_IN" ? onHand + qty : onHand - qty;
    const nextAvailable = nextOnHand - reserved;
    const updated = {
      ...current,
      onHand: nextOnHand.toFixed(3),
      available: nextAvailable.toFixed(3),
      updatedAt: new Date().toISOString(),
    };

    demoBalances = demoBalances.map((b) => (b.id === updated.id ? updated : b));

    const movement = {
      id: crypto.randomUUID(),
      productId,
      productName: updated.productName,
      productSku: updated.productSku,
      warehouseId,
      warehouseName: updated.warehouseName,
      actorName: "Demo Operator",
      type,
      quantity: qty.toFixed(3),
      notes: notes || "Simulated adjustment",
      createdAt: new Date().toISOString(),
      isSimulated: true,
    };
    demoAdjustments = [movement, ...demoAdjustments];

    return {
      success: true,
      message: "Simulated stock adjustment recorded in Demo Mode (no backend changes).",
      data: { movement, balance: updated },
    };
  },

  createTransfer: async ({ productId, fromWarehouseId, toWarehouseId, quantity, notes }) => {
    if (fromWarehouseId === toWarehouseId) {
      throw {
        status: 400,
        message: "Source and destination warehouses must be different.",
      };
    }

    const qty = Number(quantity);
    const fromBal = findOrCreateDemoBalance(productId, fromWarehouseId);
    const toBal = findOrCreateDemoBalance(productId, toWarehouseId);
    const fromAvailable = Number(fromBal.onHand) - Number(fromBal.reserved);

    if (qty > fromAvailable) {
      throw {
        status: 400,
        message: "Insufficient available stock at source warehouse (Simulated check).",
      };
    }

    const nextFromOnHand = Number(fromBal.onHand) - qty;
    const nextToOnHand = Number(toBal.onHand) + qty;

    const updatedFrom = {
      ...fromBal,
      onHand: nextFromOnHand.toFixed(3),
      available: (nextFromOnHand - Number(fromBal.reserved)).toFixed(3),
      updatedAt: new Date().toISOString(),
    };
    const updatedTo = {
      ...toBal,
      onHand: nextToOnHand.toFixed(3),
      available: (nextToOnHand - Number(toBal.reserved)).toFixed(3),
      updatedAt: new Date().toISOString(),
    };

    demoBalances = demoBalances.map((b) =>
      b.id === updatedFrom.id ? updatedFrom : b.id === updatedTo.id ? updatedTo : b
    );

    const record = {
      id: crypto.randomUUID(),
      productId,
      productName: updatedFrom.productName,
      productSku: updatedFrom.productSku,
      warehouseId: fromWarehouseId,
      warehouseName: `${updatedFrom.warehouseName} → ${updatedTo.warehouseName}`,
      actorName: "Demo Operator",
      type: "TRANSFER_OUT",
      quantity: qty.toFixed(3),
      notes: notes || "Simulated transfer",
      status: "Simulated",
      createdAt: new Date().toISOString(),
      isSimulated: true,
    };
    demoTransfers = [record, ...demoTransfers];

    return {
      success: true,
      message: "Simulated stock transfer recorded in Demo Mode (no backend changes).",
      data: { transferOut: record, fromBalance: updatedFrom, toBalance: updatedTo },
    };
  },
};
