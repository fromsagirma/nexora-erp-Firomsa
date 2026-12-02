import { api } from "@/lib/api";

export const dashboardApi = {
  getSummary: () => api.get("/dashboard/summary"),

  getProductsSummary: () =>
    api.get("/products", { params: { page: 1, limit: 1 } }),

  getWarehousesSummary: () =>
    api.get("/warehouses", { params: { page: 1, limit: 1 } }),

  getInventoryBalancesSummary: () =>
    api.get("/inventory/balances", {
      params: { page: 1, limit: 5, sort: "updatedAt DESC" },
    }),

  getRecentMovements: () =>
    api.get("/inventory/movements", {
      params: { page: 1, limit: 5, sort: "createdAt DESC" },
    }),
};
