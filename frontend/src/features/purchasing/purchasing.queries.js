import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { purchasingApi } from "@/features/purchasing/purchasing.api";
import { purchasingDemo } from "@/features/purchasing/purchasing.demo";

export const purchasingKeys = {
  all: ["purchasing"],
  orders: (mode, params) => [...purchasingKeys.all, "orders", mode, params],
  receipts: (mode, params) => [...purchasingKeys.all, "receipts", mode, params],
};

export function usePurchaseOrders(mode, params, { enabled = true } = {}) {
  const isDemo = mode === "demo";
  return useQuery({
    queryKey: purchasingKeys.orders(mode, params),
    queryFn: () =>
      isDemo ? purchasingDemo.listOrders(params) : purchasingApi.listOrders(params),
    enabled,
    placeholderData: keepPreviousData,
    select: (res) => res?.data ?? { items: [], total: 0, page: 1, pages: 1, limit: 10 },
  });
}

export function useCreatePurchaseOrder(mode) {
  const queryClient = useQueryClient();
  const isDemo = mode === "demo";

  return useMutation({
    mutationFn: (payload) =>
      isDemo ? purchasingDemo.createOrder(payload) : purchasingApi.createOrder(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: purchasingKeys.all });
    },
  });
}

export function usePurchaseReceipts(mode, params) {
  const isDemo = mode === "demo";
  return useQuery({
    queryKey: purchasingKeys.receipts(mode, params),
    queryFn: () =>
      isDemo ? purchasingDemo.listReceipts(params) : purchasingApi.listReceipts(params),
    placeholderData: keepPreviousData,
    select: (res) => res?.data ?? { items: [], total: 0, page: 1, pages: 1, limit: 10 },
  });
}

export function useCreatePurchaseReceipt(mode) {
  const queryClient = useQueryClient();
  const isDemo = mode === "demo";

  return useMutation({
    mutationFn: (payload) =>
      isDemo
        ? purchasingDemo.createReceipt(payload)
        : purchasingApi.createReceipt({
            ...payload,
            idempotencyKey: payload.idempotencyKey || crypto.randomUUID(),
          }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: purchasingKeys.all });
      if (!isDemo) {
        queryClient.invalidateQueries({ queryKey: ["inventory"] });
      }
    },
  });
}
