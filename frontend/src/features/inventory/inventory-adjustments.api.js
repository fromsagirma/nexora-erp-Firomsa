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
};
