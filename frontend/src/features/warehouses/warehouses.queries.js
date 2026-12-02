import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { warehousesApi } from "@/features/warehouses/warehouses.api";
import { dashboardKeys } from "@/features/dashboard/dashboard.queries";

export const warehouseKeys = {
  all: ["warehouses"],
  list: (params) => [...warehouseKeys.all, "list", params],
};

export function useWarehouses(params) {
  return useQuery({
    queryKey: warehouseKeys.list(params),
    queryFn: () => warehousesApi.getWarehouses(params),
    placeholderData: keepPreviousData,
    select: (res) => res?.data ?? { items: [], total: 0, page: 1, pages: 1, limit: 10 },
  });
}

export function useCreateWarehouse() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload) => warehousesApi.createWarehouse(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: warehouseKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useUpdateWarehouse() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }) => warehousesApi.updateWarehouse(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: warehouseKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}
