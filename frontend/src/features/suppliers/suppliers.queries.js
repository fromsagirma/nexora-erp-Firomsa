import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { suppliersApi } from "@/features/suppliers/suppliers.api";
import { suppliersDemo } from "@/features/suppliers/suppliers.demo";

export const supplierKeys = {
  all: ["suppliers"],
  list: (mode, params) => [...supplierKeys.all, "list", mode, params],
};

export function useSuppliers(mode, params) {
  const isDemo = mode === "demo";
  return useQuery({
    queryKey: supplierKeys.list(mode, params),
    queryFn: () =>
      isDemo ? suppliersDemo.listSuppliers(params) : suppliersApi.listSuppliers(params),
    placeholderData: keepPreviousData,
    select: (res) => res?.data ?? { items: [], total: 0, page: 1, pages: 1, limit: 10 },
  });
}

export function useCreateSupplier(mode) {
  const queryClient = useQueryClient();
  const isDemo = mode === "demo";

  return useMutation({
    mutationFn: (payload) =>
      isDemo ? suppliersDemo.createSupplier(payload) : suppliersApi.createSupplier(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: supplierKeys.all });
    },
  });
}

export function useUpdateSupplier(mode) {
  const queryClient = useQueryClient();
  const isDemo = mode === "demo";

  return useMutation({
    mutationFn: ({ id, payload }) =>
      isDemo
        ? suppliersDemo.updateSupplier(id, payload)
        : suppliersApi.updateSupplier(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: supplierKeys.all });
    },
  });
}
