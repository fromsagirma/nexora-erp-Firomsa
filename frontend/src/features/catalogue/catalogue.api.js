import { api } from "@/lib/api";

export const catalogueApi = {
  // Categories
  getCategories: (params) => api.get("/categories", { params }),

  createCategory: (payload) => api.post("/categories", payload),

  updateCategory: (id, payload) => api.put(`/categories/${id}`, payload),

  // Products
  getProducts: (params) => api.get("/products", { params }),

  createProduct: (payload) => api.post("/products", payload),

  updateProduct: (id, payload) => api.put(`/products/${id}`, payload),

  updateProductStatus: (id, isActive) =>
    api.patch(`/products/${id}/status`, { isActive }),
};
