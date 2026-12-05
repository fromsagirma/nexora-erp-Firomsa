import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { salesApi } from "@/features/sales/sales.api";
import { salesDemo } from "@/features/sales/sales.demo";

export const salesKeys = {
  all: ["sales"],
  orders: (mode, params) => [...salesKeys.all, "orders", mode, params],
  order: (mode, id) => [...salesKeys.all, "order", mode, id],
  availability: (mode) => [...salesKeys.all, "availability", mode],
};

export function useSalesOrders(mode, params, { enabled = true } = {}) {
  const isDemo = mode === "demo";
  return useQuery({
    queryKey: salesKeys.orders(mode, params),
    queryFn: () =>
      isDemo ? salesDemo.listSalesOrders(params) : salesApi.listSalesOrders(params),
    enabled,
    placeholderData: keepPreviousData,
    select: (res) => res?.data ?? { items: [], total: 0, page: 1, pages: 1, limit: 10 },
  });
}

export function useSalesInventoryAvailability(mode) {
  const isDemo = mode === "demo";
  return useQuery({
    queryKey: salesKeys.availability(mode),
    queryFn: () =>
      isDemo
        ? salesDemo.getInventoryAvailability()
        : salesApi.getInventoryAvailability(),
    select: (res) => res?.data ?? { items: [], products: [], warehouses: [] },
  });
}

export function useCreateSalesOrder(mode) {
  const queryClient = useQueryClient();
  const isDemo = mode === "demo";

  return useMutation({
    mutationFn: (payload) =>
      isDemo ? salesDemo.createSalesOrder(payload) : salesApi.createSalesOrder(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: salesKeys.all });
    },
  });
}

export function useUpdateSalesOrder(mode) {
  const queryClient = useQueryClient();
  const isDemo = mode === "demo";

  return useMutation({
    mutationFn: ({ id, payload }) =>
      isDemo
        ? salesDemo.updateSalesOrder(id, payload)
        : salesApi.updateSalesOrder(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: salesKeys.all });
    },
  });
}

export function useConfirmSalesOrder(mode) {
  const queryClient = useQueryClient();
  const isDemo = mode === "demo";

  return useMutation({
    mutationFn: (id) =>
      isDemo ? salesDemo.confirmSalesOrder(id) : salesApi.confirmSalesOrder(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: salesKeys.all });
      if (!isDemo) queryClient.invalidateQueries({ queryKey: ["inventory"] });
    },
  });
}

export function useFulfillSalesOrder(mode) {
  const queryClient = useQueryClient();
  const isDemo = mode === "demo";

  return useMutation({
    mutationFn: (id) =>
      isDemo ? salesDemo.fulfillSalesOrder(id) : salesApi.fulfillSalesOrder(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: salesKeys.all });
      if (!isDemo) queryClient.invalidateQueries({ queryKey: ["inventory"] });
    },
  });
}

export function useCancelSalesOrder(mode) {
  const queryClient = useQueryClient();
  const isDemo = mode === "demo";

  return useMutation({
    mutationFn: (id) =>
      isDemo ? salesDemo.cancelSalesOrder(id) : salesApi.cancelSalesOrder(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: salesKeys.all });
      if (!isDemo) queryClient.invalidateQueries({ queryKey: ["inventory"] });
    },
  });
}
