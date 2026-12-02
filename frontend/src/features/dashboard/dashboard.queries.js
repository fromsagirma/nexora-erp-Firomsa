import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { dashboardApi } from "@/features/dashboard/dashboard.api";

export const dashboardKeys = {
  all: ["dashboard"],
  summary: () => [...dashboardKeys.all, "summary"],
  productsSummary: () => [...dashboardKeys.all, "products-summary"],
  warehousesSummary: () => [...dashboardKeys.all, "warehouses-summary"],
  balancesSummary: () => [...dashboardKeys.all, "balances-summary"],
  recentMovements: () => [...dashboardKeys.all, "recent-movements"],
};

export function formatDashboardError(error) {
  const status = error?.status ?? 0;
  if (error?.isNetworkError || status === 0) {
    return "Unable to reach the Nexora server. Check your connection and retry.";
  }
  if (status === 401) {
    return "Your session has expired. Please sign in again.";
  }
  if (status === 403) {
    return "You do not have permission to view this data.";
  }
  if (status >= 500) {
    return "Server error while loading dashboard data.";
  }
  return error?.message || "Unable to load data.";
}

export function useDashboardSummary() {
  return useQuery({
    queryKey: dashboardKeys.summary(),
    queryFn: dashboardApi.getSummary,
    placeholderData: keepPreviousData,
    select: (res) => res?.data ?? null,
  });
}

export function useProductsSummary() {
  return useQuery({
    queryKey: dashboardKeys.productsSummary(),
    queryFn: dashboardApi.getProductsSummary,
    placeholderData: keepPreviousData,
    select: (res) => ({
      total: res?.data?.total ?? null,
    }),
  });
}

export function useWarehousesSummary() {
  return useQuery({
    queryKey: dashboardKeys.warehousesSummary(),
    queryFn: dashboardApi.getWarehousesSummary,
    placeholderData: keepPreviousData,
    select: (res) => ({
      total: res?.data?.total ?? null,
    }),
  });
}

export function useInventoryBalancesSummary() {
  return useQuery({
    queryKey: dashboardKeys.balancesSummary(),
    queryFn: dashboardApi.getInventoryBalancesSummary,
    placeholderData: keepPreviousData,
    select: (res) => ({
      total: res?.data?.total ?? null,
      items: Array.isArray(res?.data?.items) ? res.data.items : [],
    }),
  });
}

export function useRecentMovements({ enabled = true } = {}) {
  return useQuery({
    queryKey: dashboardKeys.recentMovements(),
    queryFn: dashboardApi.getRecentMovements,
    enabled,
    placeholderData: keepPreviousData,
    select: (res) => ({
      total: res?.data?.total ?? null,
      items: Array.isArray(res?.data?.items) ? res.data.items : [],
    }),
  });
}
