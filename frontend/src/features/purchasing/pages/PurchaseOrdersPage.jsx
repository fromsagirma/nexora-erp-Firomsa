import { useState } from "react";
import { Eye, Plus } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
import { WorkflowModeBanner } from "@/features/inventory/components/WorkflowModeBanner";
import { PurchaseOrderDetailDialog } from "@/features/purchasing/components/PurchaseOrderDetailDialog";
import { PurchaseOrderFormDialog } from "@/features/purchasing/components/PurchaseOrderFormDialog";
import { usePurchaseOrders } from "@/features/purchasing/purchasing.queries";
import { useDebounce } from "@/hooks/useDebounce";
import { Can } from "@/features/auth/components/Can";
import { PERMISSIONS } from "@/lib/permissions";
import { useUiStore } from "@/store/ui.store";

const PO_STATUS_VARIANTS = {
  DRAFT: "info",
  ORDERED: "pending",
  PARTIALLY_RECEIVED: "warning",
  FULLY_RECEIVED: "success",
  CANCELLED: "destructive",
};

function PurchaseOrdersPage() {
  const mode = useUiStore((state) => state.workflowMode);
  const setMode = useUiStore((state) => state.setWorkflowMode);
  const isDemo = mode === "demo";

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [formOpen, setFormOpen] = useState(false);
  const [viewingOrder, setViewingOrder] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const debouncedSearch = useDebounce(search, 300);

  const ordersQuery = usePurchaseOrders(mode, {
    page,
    limit,
    ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
    ...(statusFilter !== "all" ? { status: statusFilter } : {}),
  });

  const data = ordersQuery.data;
  const items = data?.items ?? [];

  const columns = [
    {
      id: "orderNumber",
      header: "Order #",
      cell: (row) => (
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-medium text-foreground">
            {row.orderNumber || row.id?.slice(0, 8).toUpperCase()}
          </span>
          {row.isSimulated ? (
            <Badge variant="outline" className="text-[10px]">
              Simulated
            </Badge>
          ) : null}
        </div>
      ),
    },
    {
      id: "supplierName",
      header: "Supplier",
      cell: (row) => (
        <span className="text-foreground">
          {row.supplierName || row.supplier?.name || "—"}
        </span>
      ),
    },
    {
      id: "orderDate",
      header: "Order Date",
      cell: (row) => (
        <span className="text-muted-foreground tabular-nums">
          {row.orderDate ? new Date(row.orderDate).toLocaleDateString() : "—"}
        </span>
      ),
    },
    {
      id: "total",
      header: "Total (USD)",
      align: "right",
      cellClassName: "tabular-nums font-medium",
      cell: (row) => `$${Number(row.total || 0).toFixed(2)}`,
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => (
        <StatusBadge
          variant={PO_STATUS_VARIANTS[row.status] || "neutral"}
          label={row.status?.replaceAll("_", " ")}
        />
      ),
    },
  ];

  const hasActiveFilters = Boolean(search || statusFilter !== "all");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchase Orders"
        description="Create and track supplier purchase orders through receiving."
        actions={
          <Can permission={PERMISSIONS.PURCHASING_ORDERS_MANAGE}>
            <Button type="button" size="sm" onClick={() => setFormOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Purchase Order</span>
            </Button>
          </Can>
        }
      />

      <WorkflowModeBanner
        mode={mode}
        onModeChange={(nextMode) => {
          setMode(nextMode);
          setFeedback(null);
        }}
      />

      <>
          {feedback ? (
            <Alert variant="info">
              <AlertTitle>{isDemo ? "Simulated update" : "Purchase order updated"}</AlertTitle>
              <AlertDescription>{feedback}</AlertDescription>
            </Alert>
          ) : null}

          <FilterBar
            hasActiveFilters={hasActiveFilters}
            onReset={() => {
              setSearch("");
              setStatusFilter("all");
              setPage(1);
            }}
          >
            <SearchInput
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search order # or supplier..."
              ariaLabel="Search purchase orders"
              className="w-full sm:w-64"
            />
            <Select
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter by status" className="w-full sm:w-48">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="DRAFT">Draft</SelectItem>
                <SelectItem value="ORDERED">Ordered</SelectItem>
                <SelectItem value="PARTIALLY_RECEIVED">Partially Received</SelectItem>
                <SelectItem value="FULLY_RECEIVED">Fully Received</SelectItem>
                <SelectItem value="CANCELLED">Cancelled</SelectItem>
              </SelectContent>
            </Select>
          </FilterBar>

          <DataTable
            columns={columns}
            data={items}
            isLoading={ordersQuery.isPending}
            emptyTitle="No purchase orders found"
            emptyDescription="Create a simulated purchase order to begin."
            renderRowActions={(row) => (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setViewingOrder(row)}
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
                <span>Details</span>
              </Button>
            )}
            pagination={{
              page: data?.page ?? page,
              pageSize: data?.limit ?? limit,
              totalItems: data?.total ?? 0,
              totalPages: data?.pages ?? 1,
              pageSizeOptions: [10, 25, 50],
              onPageChange: setPage,
              onPageSizeChange: (nextLimit) => {
                setLimit(nextLimit);
                setPage(1);
              },
            }}
          />

          <PurchaseOrderFormDialog
            open={formOpen}
            onOpenChange={setFormOpen}
            mode={mode}
            onSuccess={(msg) => setFeedback(msg)}
          />

          <PurchaseOrderDetailDialog
            order={viewingOrder}
            open={Boolean(viewingOrder)}
            onOpenChange={(open) => {
              if (!open) setViewingOrder(null);
            }}
          />
        </>
    </div>
  );
}

export { PurchaseOrdersPage };
