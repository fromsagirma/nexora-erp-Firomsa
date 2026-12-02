import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { catalogueApi } from "@/features/catalogue/catalogue.api";
import { dashboardKeys } from "@/features/dashboard/dashboard.queries";

export const catalogueKeys = {
  all: ["catalogue"],
  categories: () => [...catalogueKeys.all, "categories"],
  categoriesList: (params) => [...catalogueKeys.categories(), "list", params],
  products: () => [...catalogueKeys.all, "products"],
  productsList: (params) => [...catalogueKeys.products(), "list", params],
};

export function useCategories(params) {
  return useQuery({
    queryKey: catalogueKeys.categoriesList(params),
    queryFn: () => catalogueApi.getCategories(params),
    placeholderData: keepPreviousData,
    select: (res) => res?.data ?? { items: [], total: 0, page: 1, pages: 1, limit: 10 },
  });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload) => catalogueApi.createCategory(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: catalogueKeys.categories() });
    },
  });
}

export function useUpdateCategory() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }) => catalogueApi.updateCategory(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: catalogueKeys.categories() });
      queryClient.invalidateQueries({ queryKey: catalogueKeys.products() });
    },
  });
}

export function useProducts(params) {
  return useQuery({
    queryKey: catalogueKeys.productsList(params),
    queryFn: () => catalogueApi.getProducts(params),
    placeholderData: keepPreviousData,
    select: (res) => res?.data ?? { items: [], total: 0, page: 1, pages: 1, limit: 10 },
  });
}

export function useCreateProduct() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload) => catalogueApi.createProduct(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: catalogueKeys.products() });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useUpdateProduct() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }) => catalogueApi.updateProduct(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: catalogueKeys.products() });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useUpdateProductStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, isActive }) => catalogueApi.updateProductStatus(id, isActive),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: catalogueKeys.products() });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}
