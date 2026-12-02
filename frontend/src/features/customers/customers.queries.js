import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customersApi } from "@/features/customers/customers.api";
import { customersDemo } from "@/features/customers/customers.demo";

export const customerKeys = {
  all: ["customers"],
  list: (mode, params) => [...customerKeys.all, "list", mode, params],
};

export function useCustomers(mode, params) {
  const isDemo = mode === "demo";
  return useQuery({
    queryKey: customerKeys.list(mode, params),
    queryFn: () =>
      isDemo ? customersDemo.listCustomers(params) : customersApi.listCustomers(params),
    placeholderData: keepPreviousData,
    select: (res) => res?.data ?? { items: [], total: 0, page: 1, pages: 1, limit: 10 },
  });
}

export function useCreateCustomer(mode) {
  const queryClient = useQueryClient();
  const isDemo = mode === "demo";

  return useMutation({
    mutationFn: (payload) =>
      isDemo ? customersDemo.createCustomer(payload) : customersApi.createCustomer(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: customerKeys.all });
    },
  });
}

export function useUpdateCustomer(mode) {
  const queryClient = useQueryClient();
  const isDemo = mode === "demo";

  return useMutation({
    mutationFn: ({ id, payload }) =>
      isDemo
        ? customersDemo.updateCustomer(id, payload)
        : customersApi.updateCustomer(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: customerKeys.all });
    },
  });
}
