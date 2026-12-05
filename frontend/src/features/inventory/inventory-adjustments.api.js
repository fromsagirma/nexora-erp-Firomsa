import { api } from "@/lib/api";

export const inventoryAdjustmentsApi = {
  createAdjustment: ({ productId, warehouseId, quantity, type, notes, idempotencyKey }) =>
    api.post(
      "/inventory/adjustments",
      {
        productId,
        warehouseId,
        quantity,
        type,
        ...(notes ? { notes } : {}),
      },
      {
        headers: {
          "X-Idempotency-Key": idempotencyKey,
        },
      }
    ),

  listAdjustmentMovements: (params) =>
    api.get("/inventory/movements", {
      params: {
        sort: "createdAt DESC",
        ...params,
      },
    }),

  listAdjustmentRequests: (params) =>
    api.get("/inventory/adjustments", { params }),

  createAdjustmentRequest: ({ productId, warehouseId, quantity, type, notes }) =>
    api.post("/inventory/adjustments/requests", {
      productId,
      warehouseId,
      quantity,
      type,
      ...(notes ? { notes } : {}),
    }),

  approveAdjustmentRequest: (id) =>
    api.post(`/inventory/adjustments/${id}/approve`),

  rejectAdjustmentRequest: (id) =>
    api.post(`/inventory/adjustments/${id}/reject`),
};
