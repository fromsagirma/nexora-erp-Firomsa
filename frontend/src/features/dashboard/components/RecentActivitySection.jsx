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
import { StatusBadge } from "@/components/shared/StatusBadge";
import { formatDashboardError } from "@/features/dashboard/dashboard.queries";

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

function RecentActivitySection({ movementsQuery, canViewMovements }) {
  const { data, isPending, isError, error, refetch } = movementsQuery;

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
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Recent Purchasing</CardTitle>
                <StatusBadge status="neutral" label="Not connected" />
              </div>
              <CardDescription>Latest purchase orders and receipts.</CardDescription>
            </CardHeader>
            <CardContent>
              <EmptyState
                icon={ShoppingBag}
                title="Purchasing data unavailable"
                description="Purchasing endpoints are not yet connected on the backend."
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Recent Sales</CardTitle>
                <StatusBadge status="neutral" label="Not connected" />
              </div>
              <CardDescription>Latest customer sales orders.</CardDescription>
            </CardHeader>
            <CardContent>
              <EmptyState
                icon={ShoppingCart}
                title="Sales data unavailable"
                description="Sales endpoints are not yet connected on the backend."
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}

export { RecentActivitySection };
