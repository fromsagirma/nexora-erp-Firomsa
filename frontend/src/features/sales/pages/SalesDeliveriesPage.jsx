import { useState } from "react";
import { Eye, PackageCheck } from "lucide-react";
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
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable } from "@/components/shared/DataTable";
import { FilterBar } from "@/components/shared/FilterBar";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchInput } from "@/components/shared/SearchInput";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { WorkflowModeBanner } from "@/features/inventory/components/WorkflowModeBanner";
import { SalesOrderDetailDialog } from "@/features/sales/components/SalesOrderDetailDialog";
import {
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
import { useUiStore } from "@/store/ui.store";

function SalesDeliveriesPage() {
  const mode = useUiStore((state) => state.workflowMode);
  const setMode = useUiStore((state) => state.setWorkflowMode);

  const [search, setSearch] = useState("");
  const [queueFilter, setQueueFilter] = useState("CONFIRMED");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [viewingOrder, setViewingOrder] = useState(null);
  const [fulfillingOrder, setFulfillingOrder] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [actionError, setActionError] = useState(null);

  const debouncedSearch = useDebounce(search, 300);

  const ordersQuery = useSalesOrders(mode, {
    page,
    limit,
    sort: "orderDate DESC",
    status: queueFilter,
    ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
  });

  const fulfillMutation = useFulfillSalesOrder(mode);

  const data = ordersQuery.data;
  const items = data?.items ?? [];

  const handleFulfill = async () => {
    if (!fulfillingOrder) return;
    setActionError(null);
    setFeedback(null);
    try {
      const res = await fulfillMutation.mutateAsync(fulfillingOrder.id);
      setFeedback(res?.message || "Order fulfilled.");
      setFulfillingOrder(null);
      setViewingOrder(null);
    } catch (err) {
      setActionError(err?.message || "Unable to fulfill order.");
      setFulfillingOrder(null);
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
      id: "lines",
      header: "Reserved Lines",
      cell: (row) => (
        <span className="text-muted-foreground tabular-nums">
          {row.items?.length ?? 0}
        </span>
      ),
    },
    {
      id: "total",
      header: "Order Total",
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Order Fulfillment"
        description="Execute atomic fulfillment for confirmed sales orders and review completed dispatches."
      />

      <WorkflowModeBanner mode={mode} onModeChange={setMode} />

      {feedback ? (
        <Alert>
          <AlertTitle>Fulfillment recorded</AlertTitle>
          <AlertDescription>{feedback}</AlertDescription>
        </Alert>
      ) : null}

      {actionError ? (
        <Alert variant="destructive">
          <AlertTitle>Fulfillment blocked</AlertTitle>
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
              ariaLabel="Search fulfillment queue"
              className="w-full sm:w-64"
            />
            <Select
              value={queueFilter}
              onValueChange={(val) => {
                setQueueFilter(val);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter fulfillment queue" className="w-full sm:w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="CONFIRMED">Ready to Fulfill (Confirmed)</SelectItem>
                <SelectItem value="FULFILLED">Fulfilled History</SelectItem>
              </SelectContent>
            </Select>
          </FilterBar>

          <DataTable
            columns={columns}
            data={items}
            isLoading={ordersQuery.isPending}
            error={ordersQuery.error}
            onRetry={ordersQuery.refetch}
            emptyTitle={
              queueFilter === "CONFIRMED"
                ? "No confirmed orders awaiting fulfillment"
                : "No fulfilled orders yet"
            }
            emptyDescription={
              queueFilter === "CONFIRMED"
                ? "Confirm a draft sales order first to reserve stock for fulfillment."
                : "Fulfilled orders will appear here once dispatched."
            }
            renderRowActions={(row) => (
              <div className="flex items-center justify-end gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setViewingOrder(row)}
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  <span>Inspect</span>
                </Button>
                {row.status === "CONFIRMED" ? (
                  <Can permission={PERMISSIONS.SALES_ORDERS_FULFILL}>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setFulfillingOrder(row)}
                    >
                      <PackageCheck className="h-4 w-4" aria-hidden="true" />
                      <span>Fulfill</span>
                    </Button>
                  </Can>
                ) : null}
              </div>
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

          <SalesOrderDetailDialog
            order={viewingOrder}
            open={Boolean(viewingOrder)}
            onOpenChange={(open) => {
              if (!open) setViewingOrder(null);
            }}
            isBusy={fulfillMutation.isPending}
            onRequestAction={(type, order) => {
              if (type === "fulfill") {
                setFulfillingOrder(order);
              }
            }}
          />

          <ConfirmDialog
            open={Boolean(fulfillingOrder)}
            onOpenChange={(open) => {
              if (!open) setFulfillingOrder(null);
            }}
            title={`Fulfill ${fulfillingOrder?.orderNumber}?`}
            description="This atomically consumes all ACTIVE reservations on this order and deducts warehouse on-hand stock."
            confirmLabel="Confirm Fulfillment"
            variant="default"
            isConfirming={fulfillMutation.isPending}
            onConfirm={handleFulfill}
          />
        </>
    </div>
  );
}

export { SalesDeliveriesPage };
