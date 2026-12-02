import { api } from "@/lib/api";

export const inventoryApi = {
  getBalances: (params) => api.get("/inventory/balances", { params }),

  getMovements: (params) => api.get("/inventory/movements", { params }),
};
