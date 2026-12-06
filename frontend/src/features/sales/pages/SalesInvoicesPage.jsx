import { useState } from "react";
import { Download, Eye, FileText, Plus } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable } from "@/components/shared/DataTable";
import { FilterBar } from "@/components/shared/FilterBar";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchInput } from "@/components/shared/SearchInput";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Can } from "@/features/auth/components/Can";
import { WorkflowModeBanner } from "@/features/inventory/components/WorkflowModeBanner";
import { GenerateInvoiceDialog } from "@/features/sales/components/GenerateInvoiceDialog";
import { SalesInvoiceDetailDialog } from "@/features/sales/components/SalesInvoiceDetailDialog";
import { salesApi } from "@/features/sales/sales.api";
import {
  useSalesInvoices,
  useVoidSalesInvoice,
} from "@/features/sales/salesInvoices.queries";
import { formatUsd } from "@/features/sales/schemas/sales-order.schema";
import { useDebounce } from "@/hooks/useDebounce";
import { PERMISSIONS } from "@/lib/permissions";
import { useUiStore } from "@/store/ui.store";

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function SalesInvoicesPage() {
  const mode = useUiStore((state) => state.workflowMode);
  const setMode = useUiStore((state) => state.setWorkflowMode);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [generateOpen, setGenerateOpen] = useState(false);
  const [viewingInvoice, setViewingInvoice] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  const debouncedSearch = useDebounce(search, 300);

  const invoicesQuery = useSalesInvoices(mode, {
    page,
    limit,
    sort: "invoiceDate DESC",
    ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
    ...(statusFilter !== "all" ? { status: statusFilter } : {}),
  });

  const voidMutation = useVoidSalesInvoice(mode);

  const data = invoicesQuery.data;
  const items = data?.items ?? [];

  const handleDownloadPdf = async (invoice) => {
    setActionError(null);
    setDownloadingId(invoice.id);
    try {
      await salesApi.downloadSalesInvoicePdf(invoice.id, invoice.invoiceNumber);
    } catch (err) {
      setActionError(err?.message || "Failed to download invoice PDF.");
    } finally {
      setDownloadingId(null);
    }
  };

  const handleVoid = async (id, reason) => {
    setActionError(null);
    setFeedback(null);
    try {
      const updated = await voidMutation.mutateAsync({ id, reason });
      setViewingInvoice(updated);
      setFeedback(`Invoice ${updated.invoiceNumber} has been voided.`);
    } catch (err) {
      setActionError(err?.message || "Failed to void invoice.");
    }
  };

  const columns = [
    {
      id: "invoiceNumber",
      header: "Invoice #",
      cell: (row) => (
        <span className="font-medium text-foreground">{row.invoiceNumber}</span>
      ),
    },
    {
      id: "customer",
      header: "Customer",
      cell: (row) => (
        <span className="text-foreground">{row.customerName || row.customer?.name || "—"}</span>
      ),
    },
    {
      id: "salesOrder",
      header: "Sales Order",
      cell: (row) => (
        <span className="font-mono text-xs text-muted-foreground">
          {row.salesOrderId ? row.salesOrderId.slice(0, 8).toUpperCase() : "—"}
        </span>
      ),
    },
    {
      id: "invoiceDate",
      header: "Invoice Date",
      cell: (row) => <span className="text-muted-foreground">{formatDate(row.invoiceDate)}</span>,
    },
    {
      id: "dueDate",
      header: "Due Date",
      cell: (row) => <span className="text-muted-foreground">{formatDate(row.dueDate)}</span>,
    },
    {
      id: "total",
      header: "Total",
      align: "right",
      cell: (row) => (
        <span className="font-semibold tabular-nums text-foreground">
          {formatUsd(row.total)}
        </span>
      ),
    },
    {
      id: "balance",
      header: "Balance",
      align: "right",
      cell: (row) => {
        const balance = Math.max(0, Number(row.total ?? 0) - Number(row.amountPaid ?? 0));
        return (
          <span className="tabular-nums text-muted-foreground">
            {formatUsd(balance)}
          </span>
        );
      },
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => {
        const balance = Math.max(0, Number(row.total ?? 0) - Number(row.amountPaid ?? 0));
        const isOverdue =
          row.status !== "VOID" && balance > 0 && row.dueDate && new Date(row.dueDate) < new Date();
        return (
          <div className="flex flex-wrap items-center gap-1">
            {row.status === "VOID" ? (
              <StatusBadge status="danger" label="Void" />
            ) : row.status === "PAID" ? (
              <StatusBadge status="success" label="Paid" />
            ) : row.status === "PARTIALLY_PAID" ? (
              <StatusBadge status="warning" label="Partially Paid" />
            ) : (
              <StatusBadge status="info" label="Issued" />
            )}
            {isOverdue ? <StatusBadge status="danger" label="Overdue" /> : null}
          </div>
        );
      },
    },
    {
      id: "actions",
      header: "Actions",
      align: "right",
      cell: (row) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setViewingInvoice(row)}
          >
            <Eye className="mr-1 h-3.5 w-3.5" />
            View
          </Button>
          {mode !== "demo" ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={downloadingId === row.id}
              onClick={() => handleDownloadPdf(row)}
            >
              <Download className="mr-1 h-3.5 w-3.5" />
              {downloadingId === row.id ? "..." : "PDF"}
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Invoices"
        description="Issue and download customer invoices from fulfilled sales orders."
        actions={
          <Can permission={PERMISSIONS.SALES_INVOICES_CREATE}>
            <Button type="button" onClick={() => setGenerateOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              Generate Invoice
            </Button>
          </Can>
        }
      />

      <WorkflowModeBanner mode={mode} onModeChange={setMode} />

      {feedback ? (
        <Alert>
          <FileText className="h-4 w-4" />
          <AlertTitle>Success</AlertTitle>
          <AlertDescription>{feedback}</AlertDescription>
        </Alert>
      ) : null}

      {actionError ? (
        <Alert variant="destructive">
          <AlertTitle>Action failed</AlertTitle>
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      ) : null}

      <FilterBar
        search={
          <SearchInput
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            placeholder="Search by invoice # or customer..."
          />
        }
        filters={
          <Select
            value={statusFilter}
            onValueChange={(val) => {
              setStatusFilter(val);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-40">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="ISSUED">Issued</SelectItem>
              <SelectItem value="PARTIALLY_PAID">Partially Paid</SelectItem>
              <SelectItem value="PAID">Paid</SelectItem>
              <SelectItem value="VOID">Void</SelectItem>
            </SelectContent>
          </Select>
        }
      />

      <DataTable
        columns={columns}
        data={items}
        isLoading={invoicesQuery.isPending}
        error={invoicesQuery.error}
        onRetry={() => invoicesQuery.refetch()}
        emptyTitle="No sales invoices found"
        emptyDescription="Generate an invoice from a fulfilled sales order to get started."
        pagination={{
          page: data?.page ?? page,
          pages: data?.pages ?? 1,
          total: data?.total ?? items.length,
          limit: data?.limit ?? limit,
          onPageChange: setPage,
          onLimitChange: (nextLimit) => {
            setLimit(nextLimit);
            setPage(1);
          },
        }}
      />

      <GenerateInvoiceDialog
        open={generateOpen}
        onOpenChange={setGenerateOpen}
        mode={mode}
        onSuccess={(created) => {
          setFeedback(`Invoice ${created.invoiceNumber} issued successfully.`);
          setViewingInvoice(created);
        }}
      />

      <SalesInvoiceDetailDialog
        invoice={viewingInvoice}
        open={Boolean(viewingInvoice)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setViewingInvoice(null);
        }}
        mode={mode}
        onVoidInvoice={handleVoid}
        isVoiding={voidMutation.isPending}
      />
    </div>
  );
}
