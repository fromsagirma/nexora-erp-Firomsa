import { Link } from "react-router";
import { ArrowRight, Lock, ShoppingBag, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DataTable } from "@/components/shared/DataTable";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { formatDashboardError } from "@/features/dashboard/dashboard.queries";
import { formatUsd, getSalesOrderStatusProps } from "@/features/sales/schemas/sales-order.schema";

const MOVEMENT_TYPE_VARIANTS = {
  RECEIPT: "success",
  ADJUSTMENT_IN: "success",
  TRANSFER_IN: "info",
  SHIPMENT: "info",
  ADJUSTMENT_OUT: "warning",
  TRANSFER_OUT: "warning",
  RESERVATION: "pending",
  RESERVATION_RELEASE: "neutral",
};

const MOVEMENT_COLUMNS = [
  {
    id: "type",
    header: "Type",
    cell: (row) => (
      <StatusBadge
        variant={MOVEMENT_TYPE_VARIANTS[row.type] || "neutral"}
        label={row.type?.replaceAll("_", " ") || "Unknown"}
      />
    ),
  },
  {
    id: "product",
    header: "Product",
    cell: (row) => (
      <div className="min-w-0">
        <p className="truncate font-medium text-foreground">
          {row.productName || "—"}
        </p>
        <p className="text-xs text-muted-foreground">{row.productSku || "—"}</p>
      </div>
    ),
  },
  {
    id: "warehouse",
    header: "Warehouse",
    accessorKey: "warehouseName",
  },
  {
    id: "quantity",
    header: "Quantity",
    align: "right",
    cellClassName: "tabular-nums font-medium",
    accessorKey: "quantity",
  },
];

const PO_STATUS_VARIANTS = {
  DRAFT: "info",
  ORDERED: "pending",
  PARTIALLY_RECEIVED: "warning",
  FULLY_RECEIVED: "success",
  CANCELLED: "destructive",
};

function RecentActivitySection({
  movementsQuery,
  canViewMovements,
  purchaseOrdersQuery,
  canViewPurchasing,
  salesOrdersQuery,
  canViewSales,
}) {
  const { data, isPending, isError, error, refetch } = movementsQuery;
  const purchaseOrders = purchaseOrdersQuery?.data?.items ?? [];
  const salesOrders = salesOrdersQuery?.data?.items ?? [];

  return (
    <section aria-labelledby="recent-activity-heading" className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <div className="space-y-1">
              <CardTitle id="recent-activity-heading">
                Recent Inventory Movements
              </CardTitle>
              <CardDescription>
                Latest 5 stock ledger entries across warehouses.
              </CardDescription>
            </div>
            {canViewMovements ? (
              <Button asChild variant="ghost" size="sm">
                <Link to="/inventory/movements">
                  <span>View all</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            ) : null}
          </CardHeader>
          <CardContent>
            {!canViewMovements ? (
              <EmptyState
                icon={Lock}
                title="Movement history restricted"
                description="Inventory movement records are accessible to Admin, Manager, and Warehouse roles."
              />
            ) : (
              <DataTable
                columns={MOVEMENT_COLUMNS}
                data={data?.items ?? []}
                isLoading={isPending}
                error={isError ? formatDashboardError(error) : null}
                onRetry={refetch}
                emptyTitle="No inventory movements yet"
                emptyDescription="Stock receipts, adjustments, and transfers will appear here once recorded."
              />
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          {canViewPurchasing ? (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                <div>
                  <CardTitle>Recent Purchasing</CardTitle>
                  <CardDescription>Latest supplier purchase orders.</CardDescription>
                </div>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/purchasing/orders">
                    <span>View all</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                {purchaseOrdersQuery?.isPending ? (
                  <LoadingState variant="table" rows={3} label="Loading purchase orders..." />
                ) : purchaseOrdersQuery?.isError ? (
                  <ErrorState
                    title="Unable to load purchasing"
                    message={formatDashboardError(purchaseOrdersQuery.error)}
                    onRetry={purchaseOrdersQuery.refetch}
                  />
                ) : purchaseOrders.length === 0 ? (
                  <EmptyState
                    icon={ShoppingBag}
                    title="No purchase orders yet"
                    description="Created purchase orders will appear here."
                  />
                ) : (
                  <ul className="space-y-2.5">
                    {purchaseOrders.map((po) => (
                      <li
                        key={po.id}
                        className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface-soft px-3 py-2 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">
                            {po.supplier?.name || "Supplier"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {po.orderNumber || po.id.slice(0, 8).toUpperCase()} · {formatUsd(po.totalAmount ?? po.total ?? 0)}
                          </p>
                        </div>
                        <StatusBadge
                          variant={PO_STATUS_VARIANTS[po.status] || "neutral"}
                          label={po.status?.replaceAll("_", " ") || "UNKNOWN"}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ) : null}

          {canViewSales ? (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                <div>
                  <CardTitle>Recent Sales</CardTitle>
                  <CardDescription>Latest customer sales orders.</CardDescription>
                </div>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/sales/orders">
                    <span>View all</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                {salesOrdersQuery?.isPending ? (
                  <LoadingState variant="table" rows={3} label="Loading sales orders..." />
                ) : salesOrdersQuery?.isError ? (
                  <ErrorState
                    title="Unable to load sales orders"
                    message={formatDashboardError(salesOrdersQuery.error)}
                    onRetry={salesOrdersQuery.refetch}
                  />
                ) : salesOrders.length === 0 ? (
                  <EmptyState
                    icon={ShoppingCart}
                    title="No sales orders yet"
                    description="Customer sales orders will appear here."
                  />
                ) : (
                  <ul className="space-y-2.5">
                    {salesOrders.map((so) => {
                      const statusProps = getSalesOrderStatusProps(so.status);
                      return (
                        <li
                          key={so.id}
                          className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface-soft px-3 py-2 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-foreground">
                              {so.customer?.name || "Customer"}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {so.orderNumber || so.id.slice(0, 8).toUpperCase()} · {formatUsd(so.total ?? 0)}
                            </p>
                          </div>
                          <StatusBadge
                            variant={statusProps.variant}
                            label={statusProps.label}
                          />
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export { RecentActivitySection };
