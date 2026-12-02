import { api } from "@/lib/api";

export const inventoryTransfersApi = {
  createTransfer: ({
    productId,
    fromWarehouseId,
    toWarehouseId,
    quantity,
    notes,
    idempotencyKey,
  }) =>
    api.post(
      "/inventory/transfers",
      {
        productId,
        fromWarehouseId,
        toWarehouseId,
        quantity,
        ...(notes ? { notes } : {}),
      },
      {
        headers: {
          "X-Idempotency-Key": idempotencyKey,
        },
      }
    ),

  listTransferMovements: (params) =>
    api.get("/inventory/movements", {
      params: {
        sort: "createdAt DESC",
        ...params,
      },
    }),
};
