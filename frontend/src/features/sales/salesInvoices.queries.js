import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { salesApi } from "@/features/sales/sales.api";
import { salesKeys } from "@/features/sales/sales.queries";

export const salesInvoiceKeys = {
  all: ["sales-invoices"],
  list: (mode, params) => [...salesInvoiceKeys.all, "list", mode, params],
  detail: (mode, id) => [...salesInvoiceKeys.all, "detail", mode, id],
};

let demoInvoices = [];

export function useSalesInvoices(mode, params) {
  const isDemo = mode === "demo";

  return useQuery({
    queryKey: salesInvoiceKeys.list(mode, params),
    queryFn: async () => {
      if (isDemo) {
        const search = params?.search?.trim().toLowerCase() || "";
        const status = params?.status;
        let filtered = demoInvoices;
        if (status) {
          filtered = filtered.filter((inv) => inv.status === status);
        }
        if (search) {
          filtered = filtered.filter(
            (inv) =>
              inv.invoiceNumber.toLowerCase().includes(search) ||
              inv.customerName.toLowerCase().includes(search)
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

      const res = await salesApi.listSalesInvoices(params);
      return res.data;
    },
  });
}

export function useCreateSalesInvoice(mode) {
  const queryClient = useQueryClient();
  const isDemo = mode === "demo";

  return useMutation({
    mutationFn: async ({ salesOrderId, invoiceDate, dueDate, notes, order }) => {
      if (isDemo) {
        if (!order || order.status !== "FULFILLED") {
          throw {
            status: 422,
            message: "Only FULFILLED sales orders can be invoiced.",
          };
        }
        const exists = demoInvoices.find(
          (inv) => inv.salesOrderId === salesOrderId && inv.status !== "VOID"
        );
        if (exists) {
          throw {
            status: 409,
            message: `An active invoice (${exists.invoiceNumber}) already exists for this sales order.`,
          };
        }
        const seq = String(demoInvoices.length + 1).padStart(5, "0");
        const invDate = invoiceDate || new Date().toISOString();
        const due =
          dueDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
        const created = {
          id: crypto.randomUUID(),
          invoiceNumber: `INV-DEMO-${seq}`,
          salesOrderId,
          customerId: order.customerId,
          status: "ISSUED",
          invoiceDate: invDate,
          dueDate: due,
          currency: "USD",
          subtotal: order.total,
          total: order.total,
          notes: notes || null,
          customerName: order.customerName || order.customer?.name || "Demo Customer",
          customerEmail: order.customer?.email || null,
          customerPhone: order.customer?.phone || null,
          customerAddress: order.customer?.address || null,
          items: (order.items || []).map((item) => ({
            id: crypto.randomUUID(),
            productId: item.productId,
            productSku: item.productSku || item.product?.sku || "DEMO",
            productName: item.productName || item.product?.name || "Demo Product",
            productUnit: item.product?.unit || "piece",
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            lineTotal: (Number(item.quantity) * Number(item.unitPrice)).toFixed(2),
          })),
          isSimulated: true,
        };
        demoInvoices = [created, ...demoInvoices];
        return created;
      }

      const res = await salesApi.createSalesInvoiceFromOrder(salesOrderId, {
        ...(invoiceDate ? { invoiceDate } : {}),
        ...(dueDate ? { dueDate } : {}),
        ...(notes?.trim() ? { notes: notes.trim() } : {}),
      });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: salesInvoiceKeys.all });
      queryClient.invalidateQueries({ queryKey: salesKeys.all });
    },
  });
}

export function useVoidSalesInvoice(mode) {
  const queryClient = useQueryClient();
  const isDemo = mode === "demo";

  return useMutation({
    mutationFn: async ({ id, reason }) => {
      if (isDemo) {
        demoInvoices = demoInvoices.map((inv) =>
          inv.id === id
            ? {
                ...inv,
                status: "VOID",
                voidReason: reason,
                voidedAt: new Date().toISOString(),
              }
            : inv
        );
        return demoInvoices.find((inv) => inv.id === id);
      }
      const res = await salesApi.voidSalesInvoice(id, { reason });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: salesInvoiceKeys.all });
    },
  });
}
