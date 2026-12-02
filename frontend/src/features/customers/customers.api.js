import { api } from "@/lib/api";

export const customersApi = {
  listCustomers: (params) => api.get("/customers", { params }),
  getCustomerById: (id) => api.get(`/customers/${id}`),
  createCustomer: (payload) => api.post("/customers", payload),
  updateCustomer: (id, payload) => api.put(`/customers/${id}`, payload),
};
