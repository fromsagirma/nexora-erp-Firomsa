import { api } from "@/lib/api";
import { catalogueApi } from "@/features/catalogue/catalogue.api";
import { warehousesApi } from "@/features/warehouses/warehouses.api";
import { inventoryApi } from "@/features/inventory/inventory.api";

export const salesApi = {
  getInventoryAvailability: async () => {
    const [balancesRes, productsRes, warehousesRes] = await Promise.all([
      inventoryApi.getBalances({ page: 1, limit: 50 }),
      catalogueApi.getProducts({ page: 1, limit: 50, isActive: "true" }),
      warehousesApi.getWarehouses({ page: 1, limit: 50, isActive: "true" }),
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
  listSalesInvoices: (params) => api.get("/sales/invoices", { params }),
  getSalesInvoiceById: (id) => api.get(`/sales/invoices/${id}`),
  createSalesInvoiceFromOrder: (orderId, payload, idempotencyKey) =>
    api.post(`/sales/orders/${orderId}/invoice`, payload, {
      headers: {
        "X-Idempotency-Key": idempotencyKey || crypto.randomUUID(),
      },
    }),
  voidSalesInvoice: (id, payload) => api.post(`/sales/invoices/${id}/void`, payload),
  downloadSalesInvoicePdf: async (id, invoiceNumber) => {
    const blob = await api.get(`/sales/invoices/${id}/pdf`, {
      responseType: "blob",
    });
    const safeName = String(invoiceNumber || "invoice").replace(/[^a-zA-Z0-9_-]/g, "_");
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `${safeName}.pdf`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
  listCustomerPayments: (invoiceId) => api.get(`/sales/invoices/${invoiceId}/payments`),
  recordCustomerPayment: (invoiceId, { idempotencyKey, ...payload }) =>
    api.post(`/sales/invoices/${invoiceId}/payments`, payload, {
      headers: {
        "X-Idempotency-Key": idempotencyKey || crypto.randomUUID(),
      },
    }),
  reverseCustomerPayment: (paymentId, { idempotencyKey, ...payload }) =>
    api.post(`/sales/payments/${paymentId}/reverse`, payload, {
      headers: {
        "X-Idempotency-Key": idempotencyKey || crypto.randomUUID(),
      },
    }),
};
