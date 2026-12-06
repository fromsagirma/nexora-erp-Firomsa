import { useState } from "react";
import {
  CheckCircle2,
  Download,
  Eye,
  PackageCheck,
  Pencil,
  Plus,
  XCircle,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable } from "@/components/shared/DataTable";
import { FilterBar } from "@/components/shared/FilterBar";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchInput } from "@/components/shared/SearchInput";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { WorkflowModeBanner } from "@/features/inventory/components/WorkflowModeBanner";
import { SalesOrderDetailDialog } from "@/features/sales/components/SalesOrderDetailDialog";
import { SalesOrderFormDialog } from "@/features/sales/components/SalesOrderFormDialog";
import { GenerateInvoiceDialog } from "@/features/sales/components/GenerateInvoiceDialog";
import {
  useCancelSalesOrder,
  useConfirmSalesOrder,
  useFulfillSalesOrder,
  useSalesOrders,
} from "@/features/sales/sales.queries";
import {
  formatUsd,
  getSalesOrderStatusProps,
} from "@/features/sales/schemas/sales-order.schema";
import { useDebounce } from "@/hooks/useDebounce";
import { Can } from "@/features/auth/components/Can";
import { PERMISSIONS } from "@/lib/permissions";
import { downloadCsvReport } from "@/lib/downloadCsv";
import { useUiStore } from "@/store/ui.store";

const CONFIRM_COPY = {
  confirm: {
    title: "Confirm sales order & reserve stock?",
    description:
      "This validates available stock across all line warehouses and creates ACTIVE stock reservations.",
    confirmLabel: "Confirm & Reserve",
    variant: "default",
  },
  fulfill: {
    title: "Fulfill sales order atomically?",
    description:
      "This consumes active stock reservations, deducts on-hand inventory, and marks the order FULFILLED.",
    confirmLabel: "Fulfill Order",
    variant: "default",
  },
  cancel: {
    title: "Cancel sales order?",
    description:
      "If the order is confirmed, active stock reservations will be released back to available inventory.",
    confirmLabel: "Cancel Order",
    variant: "destructive",
  },
};

function SalesOrdersPage() {
  const mode = useUiStore((state) => state.workflowMode);
  const setMode = useUiStore((state) => state.setWorkflowMode);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sort, setSort] = useState("orderDate DESC");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [formOpen, setFormOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState(null);
  const [viewingOrder, setViewingOrder] = useState(null);
  const [invoicingOrder, setInvoicingOrder] = useState(null);
  const [pendingAction, setPendingAction] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [actionError, setActionError] = useState(null);

  const debouncedSearch = useDebounce(search, 300);

  const ordersQuery = useSalesOrders(mode, {
    page,
    limit,
    sort,
    ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
    ...(statusFilter !== "all" ? { status: statusFilter } : {}),
  });

  const confirmMutation = useConfirmSalesOrder(mode);
  const fulfillMutation = useFulfillSalesOrder(mode);
  const cancelMutation = useCancelSalesOrder(mode);

  const isTransitioning =
    confirmMutation.isPending ||
    fulfillMutation.isPending ||
    cancelMutation.isPending;

  const data = ordersQuery.data;
  const items = data?.items ?? [];

  const handleConfirmAction = async () => {
    if (!pendingAction) return;
    setActionError(null);
    setFeedback(null);

    try {
      let res;
      if (pendingAction.type === "confirm") {
        res = await confirmMutation.mutateAsync(pendingAction.order.id);
      } else if (pendingAction.type === "fulfill") {
        res = await fulfillMutation.mutateAsync(pendingAction.order.id);
      } else if (pendingAction.type === "cancel") {
        res = await cancelMutation.mutateAsync(pendingAction.order.id);
      }
      setFeedback(res?.message || "Sales order updated.");
      setPendingAction(null);
      setViewingOrder(null);
    } catch (err) {
      setActionError(err?.message || "Unable to complete sales order action.");
      setPendingAction(null);
    }
  };

  const columns = [
    {
      id: "orderNumber",
      header: "Order #",
      cell: (row) => (
        <div className="flex items-center gap-2">
          <span className="font-medium text-foreground tabular-nums">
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
      id: "customer",
      header: "Customer",
      cell: (row) => (
        <span className="text-foreground">
          {row.customerName || row.customer?.name || "—"}
        </span>
      ),
    },
    {
      id: "orderDate",
      header: "Order Date",
      cell: (row) => (
        <span className="text-muted-foreground tabular-nums">
          {new Date(row.orderDate).toLocaleDateString("en-US", {
            year: "numeric",
            month: "short",
            day: "numeric",
          })}
        </span>
      ),
    },
    {
      id: "items",
      header: "Lines",
      cell: (row) => (
        <span className="text-muted-foreground tabular-nums">
          {row.items?.length ?? 0}
        </span>
      ),
    },
    {
      id: "total",
      header: "Total",
      cell: (row) => (
        <span className="font-medium tabular-nums text-foreground">
          {formatUsd(row.total)}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => {
        const props = getSalesOrderStatusProps(row.status);
        return <StatusBadge status={props.status} label={props.label} />;
      },
    },
  ];

  const activeCopy = pendingAction ? CONFIRM_COPY[pendingAction.type] : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Orders"
        description="Create draft orders, reserve warehouse stock on confirmation, and track fulfillment."
        actions={
          <div className="flex items-center gap-2">
            {mode !== "demo" ? (
              <Can permission={PERMISSIONS.REPORTS_SALES_EXPORT}>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    downloadCsvReport(
                      "/reports/sales/csv",
                      statusFilter !== "all" ? { status: statusFilter } : {},
                      "sales-report.csv"
                    )
                  }
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Export CSV</span>
                </Button>
              </Can>
            ) : null}
            <Can permission={PERMISSIONS.SALES_ORDERS_CREATE}>
              <Button
                type="button"
                onClick={() => {
                  setEditingOrder(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>New sales order</span>
              </Button>
            </Can>
          </div>
        }
      />

      <WorkflowModeBanner mode={mode} onModeChange={setMode} />

      {feedback ? (
        <Alert>
          <AlertTitle>Sales order updated</AlertTitle>
          <AlertDescription>{feedback}</AlertDescription>
        </Alert>
      ) : null}

      {actionError ? (
        <Alert variant="destructive">
          <AlertTitle>Action blocked</AlertTitle>
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      ) : null}

      <>
          <FilterBar>
            <SearchInput
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search by order # or customer..."
              ariaLabel="Search sales orders"
              className="w-full sm:w-64"
            />
            <Select
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter by status" className="w-full sm:w-40">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="DRAFT">Draft</SelectItem>
                <SelectItem value="CONFIRMED">Confirmed</SelectItem>
                <SelectItem value="FULFILLED">Fulfilled</SelectItem>
                <SelectItem value="CANCELLED">Cancelled</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={sort}
              onValueChange={(val) => {
                setSort(val);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Sort sales orders" className="w-full sm:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="orderDate DESC">Newest first</SelectItem>
                <SelectItem value="orderDate ASC">Oldest first</SelectItem>
                <SelectItem value="total DESC">Highest total</SelectItem>
                <SelectItem value="total ASC">Lowest total</SelectItem>
              </SelectContent>
            </Select>
          </FilterBar>

          <DataTable
            columns={columns}
            data={items}
            isLoading={ordersQuery.isPending}
            error={ordersQuery.error}
            onRetry={ordersQuery.refetch}
            emptyTitle="No sales orders found"
            emptyDescription="Adjust your filters or create a draft sales order."
            renderRowActions={(row) => (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Actions for ${row.orderNumber}`}
                  >
                    Actions
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setViewingOrder(row)}>
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    <span>View details</span>
                  </DropdownMenuItem>
                  {row.status === "DRAFT" ? (
                    <Can permission={PERMISSIONS.SALES_ORDERS_UPDATE}>
                      <DropdownMenuItem
                        onClick={() => {
                          setEditingOrder(row);
                          setFormOpen(true);
                        }}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                        <span>Edit draft</span>
                      </DropdownMenuItem>
                    </Can>
                  ) : null}
                  {row.status === "DRAFT" ? (
                    <Can permission={PERMISSIONS.SALES_ORDERS_CONFIRM}>
                      <DropdownMenuItem
                        onClick={() => setPendingAction({ type: "confirm", order: row })}
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Confirm & Reserve</span>
                      </DropdownMenuItem>
                    </Can>
                  ) : null}
                  {row.status === "CONFIRMED" ? (
                    <Can permission={PERMISSIONS.SALES_ORDERS_FULFILL}>
                      <DropdownMenuItem
                        onClick={() => setPendingAction({ type: "fulfill", order: row })}
                      >
                        <PackageCheck className="h-4 w-4" aria-hidden="true" />
                        <span>Fulfill order</span>
                      </DropdownMenuItem>
                    </Can>
                  ) : null}
                  {row.status === "DRAFT" || row.status === "CONFIRMED" ? (
                    <Can permission={PERMISSIONS.SALES_ORDERS_CANCEL}>
                      <DropdownMenuItem
                        onClick={() => setPendingAction({ type: "cancel", order: row })}
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        <span>Cancel order</span>
                      </DropdownMenuItem>
                    </Can>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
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

          <SalesOrderFormDialog
            open={formOpen}
            onOpenChange={setFormOpen}
            mode={mode}
            order={editingOrder}
            onSuccess={(msg) => {
              setActionError(null);
              setFeedback(msg);
            }}
          />

          <SalesOrderDetailDialog
            order={viewingOrder}
            open={Boolean(viewingOrder)}
            onOpenChange={(open) => {
              if (!open) setViewingOrder(null);
            }}
            isBusy={isTransitioning}
            onRequestAction={(type, order) => setPendingAction({ type, order })}
            onGenerateInvoice={(order) => {
              setViewingOrder(null);
              setInvoicingOrder(order);
            }}
          />

          <GenerateInvoiceDialog
            open={Boolean(invoicingOrder)}
            onOpenChange={(open) => {
              if (!open) setInvoicingOrder(null);
            }}
            mode={mode}
            preselectedOrder={invoicingOrder}
            onSuccess={(created) => {
              setActionError(null);
              setFeedback(`Invoice ${created.invoiceNumber} issued successfully.`);
            }}
          />

          <ConfirmDialog
            open={Boolean(pendingAction)}
            onOpenChange={(open) => {
              if (!open) setPendingAction(null);
            }}
            title={activeCopy?.title}
            description={activeCopy?.description}
            confirmLabel={activeCopy?.confirmLabel}
            variant={activeCopy?.variant || "default"}
            isConfirming={isTransitioning}
            onConfirm={handleConfirmAction}
          />
        </>
    </div>
  );
}

export { SalesOrdersPage };
