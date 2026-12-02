import { inventoryWorkflowDemo } from "../inventory/inventory-workflow.demo.js";
import { suppliersDemo } from "../suppliers/suppliers.demo.js";

let demoOrders = [
  {
    id: "77777777-7777-4777-8777-777777777701",
    orderNumber: "PO-2026-001",
    supplierId: "66666666-6666-4666-8666-666666666601",
    supplierName: "Apex Industrial Supply Co.",
    status: "PARTIALLY_RECEIVED",
    orderDate: "2026-11-28T10:00:00.000Z",
    total: "1450.00",
    items: [
      {
        id: "88888888-8888-4888-8888-888888888801",
        productId: "11111111-1111-4111-8111-111111111101",
        productName: "Industrial Barcode Scanner",
        productSku: "SKU-1001",
        quantityOrdered: "10.000",
        quantityReceived: "4.000",
        unitCost: "120.00",
      },
      {
        id: "88888888-8888-4888-8888-888888888802",
        productId: "11111111-1111-4111-8111-111111111102",
        productName: "Thermal Shipping Labels (Roll)",
        productSku: "SKU-1002",
        quantityOrdered: "25.000",
        quantityReceived: "0.000",
        unitCost: "10.00",
      },
    ],
    isSimulated: true,
  },
  {
    id: "77777777-7777-4777-8777-777777777702",
    orderNumber: "PO-2026-002",
    supplierId: "66666666-6666-4666-8666-666666666602",
    supplierName: "Meridian Packaging Ltd.",
    status: "ORDERED",
    orderDate: "2026-11-30T14:30:00.000Z",
    total: "600.00",
    items: [
      {
        id: "88888888-8888-4888-8888-888888888803",
        productId: "11111111-1111-4111-8111-111111111103",
        productName: "Heavy-Duty Pallet Wrap",
        productSku: "SKU-1003",
        quantityOrdered: "30.000",
        quantityReceived: "0.000",
        unitCost: "20.00",
      },
    ],
    isSimulated: true,
  },
];

let demoReceipts = [
  {
    id: "99999999-9999-4999-8999-999999999901",
    purchaseOrderId: "77777777-7777-4777-8777-777777777701",
    orderNumber: "PO-2026-001",
    supplierName: "Apex Industrial Supply Co.",
    warehouseId: "22222222-2222-4222-8222-222222222201",
    warehouseName: "Main Warehouse",
    receiptDate: "2026-11-29T11:15:00.000Z",
    status: "COMPLETED",
    totalQuantityReceived: "4.000",
    notes: "Initial partial delivery (Simulated)",
    isSimulated: true,
  },
];

export const purchasingDemo = {
  listOrders: async ({ page = 1, limit = 10, search = "", status = "all" } = {}) => {
    let filtered = [...demoOrders];
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      filtered = filtered.filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(q) ||
          o.supplierName.toLowerCase().includes(q)
      );
    }
    if (status && status !== "all") {
      filtered = filtered.filter((o) => o.status === status);
    }

    const total = filtered.length;
    const pages = Math.max(1, Math.ceil(total / limit));
    const start = (page - 1) * limit;
    return {
      data: {
        items: filtered.slice(start, start + limit),
        total,
        page,
        pages,
        limit,
      },
    };
  },

  createOrder: async ({ supplierId, items }) => {
    const suppliersRes = await suppliersDemo.listSuppliers({ page: 1, limit: 50 });
    const supplier = suppliersRes.data.items.find((s) => s.id === supplierId);
    const productsRes = await inventoryWorkflowDemo.getProducts();
    const products = productsRes.data.items;

    let total = 0;
    const orderItems = items.map((item) => {
      const product = products.find((p) => p.id === item.productId);
      const qty = Number(item.quantityOrdered);
      const cost = Number(item.unitCost);
      total += qty * cost;
      return {
        id: crypto.randomUUID(),
        productId: item.productId,
        productName: product?.name ?? "Demo Product",
        productSku: product?.sku ?? "SKU-DEMO",
        quantityOrdered: qty.toFixed(3),
        quantityReceived: "0.000",
        unitCost: cost.toFixed(2),
      };
    });

    const created = {
      id: crypto.randomUUID(),
      orderNumber: `PO-2026-${String(demoOrders.length + 1).padStart(3, "0")}`,
      supplierId,
      supplierName: supplier?.name ?? "Demo Supplier",
      status: "ORDERED",
      orderDate: new Date().toISOString(),
      total: total.toFixed(2),
      items: orderItems,
      isSimulated: true,
    };

    demoOrders = [created, ...demoOrders];
    return {
      success: true,
      message: `Simulated purchase order ${created.orderNumber} created in Demo Mode (no backend changes).`,
      data: created,
    };
  },

  listReceipts: async ({ page = 1, limit = 10 } = {}) => {
    const total = demoReceipts.length;
    const pages = Math.max(1, Math.ceil(total / limit));
    const start = (page - 1) * limit;
    return {
      data: {
        items: demoReceipts.slice(start, start + limit),
        total,
        page,
        pages,
        limit,
      },
    };
  },

  createReceipt: async ({ purchaseOrderId, warehouseId, notes, items }) => {
    const order = demoOrders.find((o) => o.id === purchaseOrderId);
    if (!order) {
      throw { status: 404, message: "Simulated purchase order not found." };
    }
    if (order.status === "CANCELLED" || order.status === "FULLY_RECEIVED") {
      throw {
        status: 400,
        message: `Purchase order with status ${order.status} cannot accept receipts.`,
      };
    }

    const whRes = await inventoryWorkflowDemo.getWarehouses();
    const warehouse = whRes.data.items.find((w) => w.id === warehouseId);

    let totalReceivedThisReceipt = 0;
    const updatedItems = order.items.map((poItem) => {
      const line = items.find((i) => i.purchaseOrderItemId === poItem.id);
      const addQty = Number(line?.quantityReceived || 0);
      if (addQty <= 0) return poItem;

      const remaining = Number(poItem.quantityOrdered) - Number(poItem.quantityReceived);
      if (addQty > remaining) {
        throw {
          status: 400,
          message: `Cannot receive ${addQty.toFixed(3)} for ${poItem.productName}; remaining is ${remaining.toFixed(3)}.`,
        };
      }
      totalReceivedThisReceipt += addQty;
      return {
        ...poItem,
        quantityReceived: (Number(poItem.quantityReceived) + addQty).toFixed(3),
      };
    });

    const allFullyReceived = updatedItems.every(
      (i) => Number(i.quantityReceived) >= Number(i.quantityOrdered)
    );
    const updatedOrder = {
      ...order,
      status: allFullyReceived ? "FULLY_RECEIVED" : "PARTIALLY_RECEIVED",
      items: updatedItems,
    };
    demoOrders = demoOrders.map((o) => (o.id === order.id ? updatedOrder : o));

    const receipt = {
      id: crypto.randomUUID(),
      purchaseOrderId: order.id,
      orderNumber: order.orderNumber,
      supplierName: order.supplierName,
      warehouseId,
      warehouseName: warehouse?.name ?? "Demo Warehouse",
      receiptDate: new Date().toISOString(),
      status: "COMPLETED",
      totalQuantityReceived: totalReceivedThisReceipt.toFixed(3),
      notes: notes || "Simulated goods receipt",
      isSimulated: true,
    };
    demoReceipts = [receipt, ...demoReceipts];

    return {
      success: true,
      message: `Simulated goods receipt recorded for ${order.orderNumber} in Demo Mode (actual warehouse inventory unchanged).`,
      data: { receipt, order: updatedOrder },
    };
  },
};
