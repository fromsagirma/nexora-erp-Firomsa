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
};
