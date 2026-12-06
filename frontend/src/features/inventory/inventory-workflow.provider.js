import { catalogueApi } from "@/features/catalogue/catalogue.api";
import { warehousesApi } from "@/features/warehouses/warehouses.api";
import { inventoryApi } from "@/features/inventory/inventory.api";
import { inventoryAdjustmentsApi } from "@/features/inventory/inventory-adjustments.api";
import { inventoryTransfersApi } from "@/features/inventory/inventory-transfers.api";
import { inventoryWorkflowDemo } from "@/features/inventory/inventory-workflow.demo";

export function resolveWorkflowMode(requestedMode, isProd = Boolean(import.meta.env?.PROD)) {
  if (isProd) return "real";
  return requestedMode === "demo" ? "demo" : "real";
}

export const ENV_WORKFLOW_MODE = resolveWorkflowMode(
  import.meta.env?.VITE_INVENTORY_WORKFLOW_MODE
);

/**
 * Explicit provider boundary separating Real API calls from Demo Mode fixtures.
 * Never falls back to demo data if a real API request fails.
 */
export function getInventoryWorkflowProvider(mode = ENV_WORKFLOW_MODE) {
  if (mode === "demo") {
    return {
      mode: "demo",
      getProducts: () => inventoryWorkflowDemo.getProducts(),
      getWarehouses: () => inventoryWorkflowDemo.getWarehouses(),
      getBalances: () => inventoryWorkflowDemo.getBalances(),
      listAdjustments: () => inventoryWorkflowDemo.listAdjustments(),
      listTransfers: () => inventoryWorkflowDemo.listTransfers(),
      createAdjustment: (payload) => inventoryWorkflowDemo.createAdjustment(payload),
      createTransfer: (payload) => inventoryWorkflowDemo.createTransfer(payload),
    };
  }

  return {
    mode: "real",
    getProducts: () =>
      catalogueApi.getProducts({ page: 1, limit: 50, isActive: "true", sort: "name ASC" }),
    getWarehouses: () =>
      warehousesApi.getWarehouses({ page: 1, limit: 50, isActive: "true", sort: "name ASC" }),
    getBalances: (params) =>
      inventoryApi.getBalances({ page: 1, limit: 50, ...params }),
    listAdjustments: (params) =>
      inventoryAdjustmentsApi.listAdjustmentMovements(params),
    listTransfers: (params) =>
      inventoryTransfersApi.listTransferMovements(params),
    createAdjustment: (payload) =>
      inventoryAdjustmentsApi.createAdjustment(payload),
    createTransfer: (payload) =>
      inventoryTransfersApi.createTransfer(payload),
  };
}
