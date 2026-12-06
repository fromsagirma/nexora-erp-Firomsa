import { api } from "@/lib/api";

export const purchasingApi = {
  listOrders: (params) => api.get("/purchasing/orders", { params }),
  getOrderById: (id) => api.get(`/purchasing/orders/${id}`),
  createOrder: (payload) => api.post("/purchasing/orders", payload),
  updateOrderStatus: (id, status) =>
    api.patch(`/purchasing/orders/${id}/status`, { status }),
  listReceipts: (params) => api.get("/purchasing/receipts", { params }),
  createReceipt: ({ idempotencyKey, ...payload }) =>
    api.post(
      "/purchasing/receipts",
      payload,
      idempotencyKey
        ? { headers: { "X-Idempotency-Key": idempotencyKey } }
        : undefined
    ),
  listSupplierInvoices: (params) => api.get("/purchasing/invoices", { params }),
  getSupplierInvoiceById: (id) => api.get(`/purchasing/invoices/${id}`),
  recordSupplierInvoice: ({ idempotencyKey, ...payload }) =>
    api.post("/purchasing/invoices", payload, {
      headers: {
        "X-Idempotency-Key": idempotencyKey || crypto.randomUUID(),
      },
    }),
  reviewSupplierInvoice: (id, payload) =>
    api.post(`/purchasing/invoices/${id}/review`, payload),
  voidSupplierInvoice: (id, payload) =>
    api.post(`/purchasing/invoices/${id}/void`, payload),
  listSupplierPayments: (invoiceId) => api.get(`/purchasing/invoices/${invoiceId}/payments`),
  recordSupplierPayment: (invoiceId, { idempotencyKey, ...payload }) =>
    api.post(`/purchasing/invoices/${invoiceId}/payments`, payload, {
      headers: {
        "X-Idempotency-Key": idempotencyKey || crypto.randomUUID(),
      },
    }),
  reverseSupplierPayment: (paymentId, { idempotencyKey, ...payload }) =>
    api.post(`/purchasing/payments/${paymentId}/reverse`, payload, {
      headers: {
        "X-Idempotency-Key": idempotencyKey || crypto.randomUUID(),
      },
    }),
};
