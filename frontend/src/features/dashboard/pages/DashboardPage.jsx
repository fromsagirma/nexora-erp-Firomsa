import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Boxes,
  Building2,
  ClipboardList,
  DollarSign,
  RefreshCw,
  Scale,
  Truck,
  Warehouse,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/PageHeader";
import { SummaryCard } from "@/features/dashboard/components/SummaryCard";
import { QuickActionsSection } from "@/features/dashboard/components/QuickActionsSection";
import { InventoryOverviewSection } from "@/features/dashboard/components/InventoryOverviewSection";
import { RecentActivitySection } from "@/features/dashboard/components/RecentActivitySection";
import { SalesChartSection } from "@/features/dashboard/components/SalesChartSection";
import {
  dashboardKeys,
  formatDashboardError,
  useDashboardSummary,
  useInventoryBalancesSummary,
  useProductsSummary,
  useRecentMovements,
  useWarehousesSummary,
} from "@/features/dashboard/dashboard.queries";
import { formatUsd } from "@/features/sales/schemas/sales-order.schema";
import { useAuthStore } from "@/features/auth/auth.store";
import { hasRole } from "@/lib/permissions";
import { cn } from "@/lib/utils";

const MOVEMENTS_ALLOWED_ROLES = ["Admin", "Manager", "Warehouse"];

function formatCurrentDate() {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date());
}

function DashboardPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const canViewMovements = hasRole(user, MOVEMENTS_ALLOWED_ROLES);

  const summaryQuery = useDashboardSummary();
  const productsQuery = useProductsSummary();
  const warehousesQuery = useWarehousesSummary();
  const balancesQuery = useInventoryBalancesSummary();
  const movementsQuery = useRecentMovements({ enabled: canViewMovements });

  const isRefreshing =
    summaryQuery.isFetching ||
    productsQuery.isFetching ||
    warehousesQuery.isFetching ||
    balancesQuery.isFetching ||
    (canViewMovements && movementsQuery.isFetching);

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
  };

  const summary = summaryQuery.data;
  const pendingOrdersTotal =
    summary != null
      ? Number(summary.pendingPurchaseOrders ?? 0) + Number(summary.pendingSalesOrders ?? 0)
      : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description={`Supply-chain & inventory overview • ${formatCurrentDate()}`}
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={isRefreshing}
          >
            <RefreshCw
              className={cn("h-4 w-4", isRefreshing && "animate-spin")}
              aria-hidden="true"
            />
            <span>{isRefreshing ? "Refreshing..." : "Refresh"}</span>
          </Button>
        }
      />

      <section aria-label="Summary metrics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard
          title="Sales Total"
          icon={DollarSign}
          value={summary ? formatUsd(summary.salesTotal) : null}
          subtitle="Confirmed & fulfilled orders"
          isLoading={summaryQuery.isPending}
          isError={summaryQuery.isError}
          errorMessage={formatDashboardError(summaryQuery.error)}
          onRetry={summaryQuery.refetch}
        />

        <SummaryCard
          title="Pending Orders"
          icon={ClipboardList}
          value={pendingOrdersTotal}
          subtitle={
            summary
              ? `${summary.pendingSalesOrders} sales · ${summary.pendingPurchaseOrders} purchasing`
              : "Open sales & purchase orders"
          }
          isLoading={summaryQuery.isPending}
          isError={summaryQuery.isError}
          errorMessage={formatDashboardError(summaryQuery.error)}
          onRetry={summaryQuery.refetch}
        />

        <SummaryCard
          title="Low-Stock Alerts"
          icon={AlertTriangle}
          value={summary?.lowStockCount}
          subtitle="Balances at or below reorder level"
          isLoading={summaryQuery.isPending}
          isError={summaryQuery.isError}
          errorMessage={formatDashboardError(summaryQuery.error)}
          onRetry={summaryQuery.refetch}
        />

        <SummaryCard
          title="Total Products"
          icon={Boxes}
          value={productsQuery.data?.total}
          subtitle="Registered catalogue SKUs"
          isLoading={productsQuery.isPending}
          isError={productsQuery.isError}
          errorMessage={formatDashboardError(productsQuery.error)}
          onRetry={productsQuery.refetch}
        />

        <SummaryCard
          title="Warehouses"
          icon={Warehouse}
          value={warehousesQuery.data?.total}
          subtitle="Configured storage sites"
          isLoading={warehousesQuery.isPending}
          isError={warehousesQuery.isError}
          errorMessage={formatDashboardError(warehousesQuery.error)}
          onRetry={warehousesQuery.refetch}
        />

        <SummaryCard
          title="Stock Lines"
          icon={Scale}
          value={balancesQuery.data?.total}
          subtitle="SKU-warehouse balance rows"
          isLoading={balancesQuery.isPending}
          isError={balancesQuery.isError}
          errorMessage={formatDashboardError(balancesQuery.error)}
          onRetry={balancesQuery.refetch}
        />

        <SummaryCard
          title="Suppliers"
          icon={Truck}
          value={summary?.suppliersCount}
          subtitle="Active vendor accounts"
          isLoading={summaryQuery.isPending}
          isError={summaryQuery.isError}
          errorMessage={formatDashboardError(summaryQuery.error)}
          onRetry={summaryQuery.refetch}
        />

        <SummaryCard
          title="Customers"
          icon={Building2}
          value={summary?.customersCount}
          subtitle="Active customer accounts"
          isLoading={summaryQuery.isPending}
          isError={summaryQuery.isError}
          errorMessage={formatDashboardError(summaryQuery.error)}
          onRetry={summaryQuery.refetch}
        />
      </section>

      <SalesChartSection summaryQuery={summaryQuery} />

      <QuickActionsSection />

      <InventoryOverviewSection balancesQuery={balancesQuery} />

      <RecentActivitySection
        movementsQuery={movementsQuery}
        canViewMovements={canViewMovements}
      />
    </div>
  );
}

export { DashboardPage };
