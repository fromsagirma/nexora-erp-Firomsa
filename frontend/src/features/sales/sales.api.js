import { api } from "@/lib/api";
import { catalogueApi } from "@/features/catalogue/catalogue.api";
import { warehousesApi } from "@/features/warehouses/warehouses.api";
import { inventoryApi } from "@/features/inventory/inventory.api";

export const salesApi = {
  getInventoryAvailability: async () => {
    const [balancesRes, productsRes, warehousesRes] = await Promise.all([
      inventoryApi.getBalances({ page: 1, limit: 100 }),
      catalogueApi.getProducts({ page: 1, limit: 100, isActive: "true" }),
      warehousesApi.getWarehouses({ page: 1, limit: 100, isActive: "true" }),
    ]);

    return {
      data: {
        items: balancesRes?.data?.items ?? [],
        products: productsRes?.data?.items ?? [],
        warehouses: warehousesRes?.data?.items ?? [],
      },
    };
  },
  listSalesOrders: (params) => api.get("/sales/orders", { params }),
  getSalesOrderById: (id) => api.get(`/sales/orders/${id}`),
  createSalesOrder: (payload) => api.post("/sales/orders", payload),
  updateSalesOrder: (id, payload) => api.put(`/sales/orders/${id}`, payload),
  confirmSalesOrder: (id) => api.post(`/sales/orders/${id}/confirm`),
  fulfillSalesOrder: (id, idempotencyKey) =>
    api.post(
      `/sales/orders/${id}/fulfill`,
      {},
      {
        headers: {
          "X-Idempotency-Key": idempotencyKey || crypto.randomUUID(),
        },
      }
    ),
  cancelSalesOrder: (id) => api.post(`/sales/orders/${id}/cancel`),
};
