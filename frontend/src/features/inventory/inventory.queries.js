import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { inventoryApi } from "@/features/inventory/inventory.api";

export const inventoryKeys = {
  all: ["inventory"],
  balances: () => [...inventoryKeys.all, "balances"],
  balancesList: (params) => [...inventoryKeys.balances(), "list", params],
  movements: () => [...inventoryKeys.all, "movements"],
  movementsList: (params) => [...inventoryKeys.movements(), "list", params],
};

export function useInventoryBalances(params) {
  return useQuery({
    queryKey: inventoryKeys.balancesList(params),
    queryFn: () => inventoryApi.getBalances(params),
    staleTime: 15 * 1000,
    placeholderData: keepPreviousData,
    select: (res) => res?.data ?? { items: [], total: 0, page: 1, pages: 1, limit: 10 },
  });
}

export function useInventoryMovements(params, { enabled = true } = {}) {
  return useQuery({
    queryKey: inventoryKeys.movementsList(params),
    queryFn: () => inventoryApi.getMovements(params),
    enabled,
    staleTime: 15 * 1000,
    placeholderData: keepPreviousData,
    select: (res) => res?.data ?? { items: [], total: 0, page: 1, pages: 1, limit: 10 },
  });
}
