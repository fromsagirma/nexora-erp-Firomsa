import { useState } from "react";
import { Eye, FileCheck2, Plus } from "lucide-react";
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
import {
  getMatchBadge,
  getSupplierInvoiceStatusBadge,
  SupplierInvoiceDetailDialog,
} from "@/features/purchasing/components/SupplierInvoiceDetailDialog";
import { SupplierInvoiceFormDialog } from "@/features/purchasing/components/SupplierInvoiceFormDialog";
import {
  useReviewSupplierInvoice,
  useSupplierInvoices,
  useVoidSupplierInvoice,
} from "@/features/purchasing/supplierInvoices.queries";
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

export function SupplierInvoicesPage() {
  const mode = useUiStore((state) => state.workflowMode);
  const setMode = useUiStore((state) => state.setWorkflowMode);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [formOpen, setFormOpen] = useState(false);
  const [viewingInvoice, setViewingInvoice] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [actionError, setActionError] = useState(null);

  const debouncedSearch = useDebounce(search, 300);

  const invoicesQuery = useSupplierInvoices(mode, {
    page,
    limit,
    sort: "invoiceDate DESC",
    ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
    ...(statusFilter !== "all" ? { status: statusFilter } : {}),
  });

  const reviewMutation = useReviewSupplierInvoice(mode);
  const voidMutation = useVoidSupplierInvoice(mode);

  const data = invoicesQuery.data;
  const items = data?.items ?? [];

  const handleReview = async (id, decision, reviewNotes) => {
    setActionError(null);
    setFeedback(null);
    try {
      const updated = await reviewMutation.mutateAsync({ id, decision, reviewNotes });
      setViewingInvoice(updated);
      setFeedback(`Supplier invoice ${updated.internalNumber} marked ${updated.status}.`);
    } catch (err) {
      setActionError(err?.message || "Failed to review supplier invoice.");
    }
  };

  const handleVoid = async (id, reason) => {
    setActionError(null);
    setFeedback(null);
    try {
      const updated = await voidMutation.mutateAsync({ id, reason });
      setViewingInvoice(updated);
      setFeedback(`Supplier invoice ${updated.internalNumber} voided.`);
    } catch (err) {
      setActionError(err?.message || "Failed to void supplier invoice.");
    }
  };

  const columns = [
    {
      id: "internalNumber",
      header: "Internal #",
      cell: (row) => <span className="font-medium text-foreground">{row.internalNumber}</span>,
    },
    {
      id: "supplierInvoiceNumber",
      header: "Supplier Bill #",
      cell: (row) => <span className="font-mono text-xs">{row.supplierInvoiceNumber}</span>,
    },
    {
      id: "supplier",
      header: "Supplier",
      cell: (row) => <span>{row.supplierName || row.supplier?.name || "—"}</span>,
    },
    {
      id: "invoiceDate",
      header: "Invoice Date",
      cell: (row) => (
        <span className="text-muted-foreground">{formatDate(row.invoiceDate)}</span>
      ),
    },
    {
      id: "total",
      header: "Total",
      align: "right",
      cell: (row) => (
        <span className="font-semibold tabular-nums">{formatUsd(row.total)}</span>
      ),
    },
    {
      id: "balance",
      header: "Balance",
      align: "right",
      cell: (row) => {
        const balance = Math.max(0, Number(row.total ?? 0) - Number(row.amountPaid ?? 0));
        return <span className="tabular-nums text-muted-foreground">{formatUsd(balance)}</span>;
      },
    },
    {
      id: "matchStatus",
      header: "3-Way Match",
      cell: (row) => {
        const mb = getMatchBadge(row.matchStatus);
        return <StatusBadge status={mb.status} label={mb.label} />;
      },
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => {
        const sb = getSupplierInvoiceStatusBadge(row.status);
        return <StatusBadge status={sb.status} label={sb.label} />;
      },
    },
    {
      id: "actions",
      header: "Actions",
      align: "right",
      cell: (row) => (
        <Button type="button" variant="ghost" size="sm" onClick={() => setViewingInvoice(row)}>
          <Eye className="mr-1 h-3.5 w-3.5" />
          View
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Supplier Invoices"
        description="Record supplier bills and verify 3-way match against Purchase Orders and Goods Receipts."
        actions={
          <Can permission={PERMISSIONS.PURCHASING_INVOICES_CREATE}>
            <Button type="button" onClick={() => setFormOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              Record Supplier Invoice
            </Button>
          </Can>
        }
      />

      <WorkflowModeBanner mode={mode} onModeChange={setMode} />

      {feedback ? (
        <Alert>
          <FileCheck2 className="h-4 w-4" />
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
            placeholder="Search by internal #, bill #, or supplier..."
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
            <SelectTrigger className="w-44">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="MATCHED">Matched</SelectItem>
              <SelectItem value="DISCREPANCY">Discrepancy</SelectItem>
              <SelectItem value="APPROVED">Approved</SelectItem>
              <SelectItem value="DISPUTED">Disputed</SelectItem>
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
        emptyTitle="No supplier invoices recorded"
        emptyDescription="Record a supplier invoice to compare billed quantities and costs against Purchase Orders and Goods Receipts."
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

      <SupplierInvoiceFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        mode={mode}
        onSuccess={(created) => {
          setFeedback(`Supplier invoice ${created.internalNumber} recorded (${created.status}).`);
          setViewingInvoice(created);
        }}
      />

      <SupplierInvoiceDetailDialog
        invoice={viewingInvoice}
        open={Boolean(viewingInvoice)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setViewingInvoice(null);
        }}
        onReview={handleReview}
        onVoid={handleVoid}
        isBusy={reviewMutation.isPending || voidMutation.isPending}
      />
    </div>
  );
}
