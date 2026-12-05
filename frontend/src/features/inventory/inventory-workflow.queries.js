import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { dashboardKeys } from "@/features/dashboard/dashboard.queries";
import { inventoryKeys } from "@/features/inventory/inventory.queries";
import { inventoryAdjustmentsApi } from "@/features/inventory/inventory-adjustments.api";
import { getInventoryWorkflowProvider } from "@/features/inventory/inventory-workflow.provider";

export const workflowKeys = {
  products: (mode) => [...inventoryKeys.all, "workflow-products", mode],
  warehouses: (mode) => [...inventoryKeys.all, "workflow-warehouses", mode],
  balances: (mode, params) => [...inventoryKeys.balances(), "workflow", mode, params],
  adjustments: (mode, params) => [...inventoryKeys.movements(), "adjustments", mode, params],
  adjustmentRequests: (params) => [...inventoryKeys.all, "adjustment-requests", params],
  transfers: (mode, params) => [...inventoryKeys.movements(), "transfers", mode, params],
};

export function useWorkflowProducts(mode, { enabled = true } = {}) {
  const provider = getInventoryWorkflowProvider(mode);
  return useQuery({
    queryKey: workflowKeys.products(mode),
    queryFn: () => provider.getProducts(),
    enabled,
    select: (res) => res?.data?.items ?? [],
  });
}

export function useWorkflowWarehouses(mode, { enabled = true } = {}) {
  const provider = getInventoryWorkflowProvider(mode);
  return useQuery({
    queryKey: workflowKeys.warehouses(mode),
    queryFn: () => provider.getWarehouses(),
    enabled,
    select: (res) => res?.data?.items ?? [],
  });
}

export function useWorkflowBalances(mode, params = {}, { enabled = true } = {}) {
  const provider = getInventoryWorkflowProvider(mode);
  return useQuery({
    queryKey: workflowKeys.balances(mode, params),
    queryFn: () => provider.getBalances(params),
    enabled,
    staleTime: 15 * 1000,
    placeholderData: keepPreviousData,
    select: (res) => res?.data?.items ?? [],
  });
}

export function useAdjustmentHistory(mode, params, { enabled = true } = {}) {
  const provider = getInventoryWorkflowProvider(mode);
  return useQuery({
    queryKey: workflowKeys.adjustments(mode, params),
    queryFn: () => provider.listAdjustments(params),
    enabled,
    staleTime: 15 * 1000,
    placeholderData: keepPreviousData,
    select: (res) => res?.data ?? { items: [], total: 0, page: 1, pages: 1, limit: 10 },
  });
}

export function useTransferHistory(mode, params, { enabled = true } = {}) {
  const provider = getInventoryWorkflowProvider(mode);
  return useQuery({
    queryKey: workflowKeys.transfers(mode, params),
    queryFn: () => provider.listTransfers(params),
    enabled,
    staleTime: 15 * 1000,
    placeholderData: keepPreviousData,
    select: (res) => res?.data ?? { items: [], total: 0, page: 1, pages: 1, limit: 10 },
  });
}

export function useCreateAdjustment(mode) {
  const queryClient = useQueryClient();
  const provider = getInventoryWorkflowProvider(mode);

  return useMutation({
    mutationFn: (payload) => provider.createAdjustment(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
      if (mode === "real") {
        queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      }
    },
  });
}

export function useCreateTransfer(mode) {
  const queryClient = useQueryClient();
  const provider = getInventoryWorkflowProvider(mode);

  return useMutation({
    mutationFn: (payload) => provider.createTransfer(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
      if (mode === "real") {
        queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      }
    },
  });
}

export function useAdjustmentRequests(params = {}, { enabled = true } = {}) {
  return useQuery({
    queryKey: workflowKeys.adjustmentRequests(params),
    queryFn: () => inventoryAdjustmentsApi.listAdjustmentRequests(params),
    enabled,
    staleTime: 15 * 1000,
    placeholderData: keepPreviousData,
    select: (res) => res?.data ?? { items: [], total: 0, page: 1, pages: 1, limit: 10 },
  });
}

export function useCreateAdjustmentRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => inventoryAdjustmentsApi.createAdjustmentRequest(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
    },
  });
}

export function useApproveAdjustmentRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => inventoryAdjustmentsApi.approveAdjustmentRequest(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useRejectAdjustmentRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => inventoryAdjustmentsApi.rejectAdjustmentRequest(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: inventoryKeys.all });
    },
  });
}
