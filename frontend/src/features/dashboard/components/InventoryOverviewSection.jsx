import { Link } from "react-router";
import { AlertTriangle, ArrowRight } from "lucide-react";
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

const BALANCE_COLUMNS = [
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
    id: "onHand",
    header: "On Hand",
    align: "right",
    cellClassName: "tabular-nums",
    accessorKey: "onHand",
  },
  {
    id: "reserved",
    header: "Reserved",
    align: "right",
    cellClassName: "tabular-nums text-muted-foreground",
    accessorKey: "reserved",
  },
  {
    id: "available",
    header: "Available",
    align: "right",
    cellClassName: "tabular-nums font-medium",
    accessorKey: "available",
  },
];

function InventoryOverviewSection({ balancesQuery, summaryQuery }) {
  const { data, isPending, isError, error, refetch } = balancesQuery;
  const lowStockItems = summaryQuery?.data?.lowStockItems ?? [];
  const lowStockCount = summaryQuery?.data?.lowStockCount ?? 0;

  return (
    <section aria-labelledby="inventory-overview-heading" className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div className="space-y-1">
            <CardTitle id="inventory-overview-heading">Inventory Overview</CardTitle>
            <CardDescription>
              Latest stock balance records across warehouses (top 5 by recent update).
            </CardDescription>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link to="/inventory/balances">
              <span>View all</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={BALANCE_COLUMNS}
            data={data?.items ?? []}
            isLoading={isPending}
            error={isError ? formatDashboardError(error) : null}
            onRetry={refetch}
            emptyTitle="No stock balances recorded"
            emptyDescription="No product stock balances have been recorded in any warehouse yet."
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>Low-Stock Alerts</CardTitle>
            <StatusBadge
              variant={lowStockCount > 0 ? "warning" : "success"}
              label={lowStockCount > 0 ? `${lowStockCount} alert${lowStockCount === 1 ? "" : "s"}` : "Healthy"}
            />
          </div>
          <CardDescription>
            Products at or below reorder threshold.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {summaryQuery?.isPending ? (
            <LoadingState variant="table" rows={3} label="Loading low-stock alerts..." />
          ) : summaryQuery?.isError ? (
            <ErrorState
              title="Unable to load low-stock alerts"
              message={formatDashboardError(summaryQuery.error)}
              onRetry={summaryQuery.refetch}
            />
          ) : lowStockItems.length === 0 ? (
            <EmptyState
              icon={AlertTriangle}
              title="No low-stock alerts"
              description="All active stocked items are above their reorder thresholds."
            />
          ) : (
            <ul className="space-y-2.5">
              {lowStockItems.map((item) => (
                <li
                  key={`${item.productId}-${item.warehouseId}`}
                  className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface-soft px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">{item.productName}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {item.productSku} · {item.warehouseName}
                    </p>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <p className="font-semibold text-warning">{item.available}</p>
                    <p className="text-xs text-muted-foreground">Min {item.reorderLevel}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

export { InventoryOverviewSection };
