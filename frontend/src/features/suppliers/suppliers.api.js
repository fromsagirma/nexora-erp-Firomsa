import { api } from "@/lib/api";

export const suppliersApi = {
  listSuppliers: (params) => api.get("/suppliers", { params }),
  getSupplierById: (id) => api.get(`/suppliers/${id}`),
  createSupplier: (payload) => api.post("/suppliers", payload),
  updateSupplier: (id, payload) => api.put(`/suppliers/${id}`, payload),
};
