import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { purchasingApi } from "@/features/purchasing/purchasing.api";
import { purchasingKeys } from "@/features/purchasing/purchasing.queries";

export const supplierInvoiceKeys = {
  all: ["supplier-invoices"],
  list: (mode, params) => [...supplierInvoiceKeys.all, "list", mode, params],
  detail: (mode, id) => [...supplierInvoiceKeys.all, "detail", mode, id],
};

let demoSupplierInvoices = [];

export function useSupplierInvoices(mode, params) {
  const isDemo = mode === "demo";

  return useQuery({
    queryKey: supplierInvoiceKeys.list(mode, params),
    queryFn: async () => {
      if (isDemo) {
        const search = params?.search?.trim().toLowerCase() || "";
        const status = params?.status;
        const matchStatus = params?.matchStatus;
        let filtered = demoSupplierInvoices;
        if (status) filtered = filtered.filter((inv) => inv.status === status);
        if (matchStatus) filtered = filtered.filter((inv) => inv.matchStatus === matchStatus);
        if (search) {
          filtered = filtered.filter(
            (inv) =>
              inv.internalNumber.toLowerCase().includes(search) ||
              inv.supplierInvoiceNumber.toLowerCase().includes(search) ||
              inv.supplierName.toLowerCase().includes(search)
          );
        }
        const page = Number(params?.page) || 1;
        const limit = Number(params?.limit) || 10;
        const start = (page - 1) * limit;
        return {
          items: filtered.slice(start, start + limit),
          total: filtered.length,
          page,
          pages: Math.max(1, Math.ceil(filtered.length / limit)),
          limit,
        };
      }

      const res = await purchasingApi.listSupplierInvoices(params);
      return res.data;
    },
  });
}

export function useRecordSupplierInvoice(mode) {
  const queryClient = useQueryClient();
  const isDemo = mode === "demo";

  return useMutation({
    mutationFn: async (payload) => {
      if (isDemo) {
        const seq = String(demoSupplierInvoices.length + 1).padStart(5, "0");
        const created = {
          id: crypto.randomUUID(),
          internalNumber: `SINV-DEMO-${seq}`,
          ...payload,
          status: "MATCHED",
          matchStatus: "MATCHED",
          currency: "USD",
          subtotal: "0.00",
          total: "0.00",
          supplierName: "Demo Supplier",
          isSimulated: true,
        };
        demoSupplierInvoices = [created, ...demoSupplierInvoices];
        return created;
      }

      const res = await purchasingApi.recordSupplierInvoice(payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: supplierInvoiceKeys.all });
      queryClient.invalidateQueries({ queryKey: purchasingKeys.all });
    },
  });
}

export function useReviewSupplierInvoice(mode) {
  const queryClient = useQueryClient();
  const isDemo = mode === "demo";

  return useMutation({
    mutationFn: async ({ id, decision, reviewNotes }) => {
      if (isDemo) {
        demoSupplierInvoices = demoSupplierInvoices.map((inv) =>
          inv.id === id ? { ...inv, status: decision, reviewNotes } : inv
        );
        return demoSupplierInvoices.find((inv) => inv.id === id);
      }
      const res = await purchasingApi.reviewSupplierInvoice(id, { decision, reviewNotes });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: supplierInvoiceKeys.all });
    },
  });
}

export function useVoidSupplierInvoice(mode) {
  const queryClient = useQueryClient();
  const isDemo = mode === "demo";

  return useMutation({
    mutationFn: async ({ id, reason }) => {
      if (isDemo) {
        demoSupplierInvoices = demoSupplierInvoices.map((inv) =>
          inv.id === id ? { ...inv, status: "VOID", voidReason: reason } : inv
        );
        return demoSupplierInvoices.find((inv) => inv.id === id);
      }
      const res = await purchasingApi.voidSupplierInvoice(id, { reason });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: supplierInvoiceKeys.all });
    },
  });
}
