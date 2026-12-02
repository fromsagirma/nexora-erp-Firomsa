import { api } from "@/lib/api";

export const warehousesApi = {
  getWarehouses: (params) => api.get("/warehouses", { params }),

  createWarehouse: (payload) => api.post("/warehouses", payload),

  updateWarehouse: (id, payload) => api.put(`/warehouses/${id}`, payload),
};
