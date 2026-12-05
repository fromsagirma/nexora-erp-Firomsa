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
import { usePurchaseOrders } from "@/features/purchasing/purchasing.queries";
import { useSalesOrders } from "@/features/sales/sales.queries";
import { formatUsd } from "@/features/sales/schemas/sales-order.schema";
import { useAuthStore } from "@/features/auth/auth.store";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { cn } from "@/lib/utils";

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
  const canViewMovements = hasPermission(user, PERMISSIONS.INVENTORY_MOVEMENTS_VIEW);
  const canViewPurchasingMetrics = hasPermission(
    user,
    PERMISSIONS.DASHBOARD_PURCHASING_VIEW
  );
  const canViewPurchasing = hasPermission(user, PERMISSIONS.PURCHASING_ORDERS_VIEW);
  const canViewSales = hasPermission(user, PERMISSIONS.SALES_ORDERS_VIEW);

  const summaryQuery = useDashboardSummary();
  const productsQuery = useProductsSummary();
  const warehousesQuery = useWarehousesSummary();
  const balancesQuery = useInventoryBalancesSummary();
  const movementsQuery = useRecentMovements({ enabled: canViewMovements });
  const purchaseOrdersQuery = usePurchaseOrders(
    "real",
    { page: 1, limit: 5, sort: "orderDate DESC" },
    { enabled: canViewPurchasing }
  );
  const salesOrdersQuery = useSalesOrders(
    "real",
    { page: 1, limit: 5, sort: "orderDate DESC" },
    { enabled: canViewSales }
  );

  const isRefreshing =
    summaryQuery.isFetching ||
    productsQuery.isFetching ||
    warehousesQuery.isFetching ||
    balancesQuery.isFetching ||
    (canViewMovements && movementsQuery.isFetching) ||
    (canViewPurchasing && purchaseOrdersQuery.isFetching) ||
    (canViewSales && salesOrdersQuery.isFetching);

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
  };

  const summary = summaryQuery.data;
  const pendingOrdersTotal =
    summary != null
      ? Number(summary.pendingSalesOrders ?? 0) +
        (canViewPurchasingMetrics ? Number(summary.pendingPurchaseOrders ?? 0) : 0)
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
              ? canViewPurchasingMetrics
                ? `${summary.pendingSalesOrders} sales · ${summary.pendingPurchaseOrders} purchasing`
                : `${summary.pendingSalesOrders} open sales orders`
              : "Open orders"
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

        {canViewPurchasingMetrics ? (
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
        ) : null}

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

      <InventoryOverviewSection
        balancesQuery={balancesQuery}
        summaryQuery={summaryQuery}
      />

      <RecentActivitySection
        movementsQuery={movementsQuery}
        canViewMovements={canViewMovements}
        purchaseOrdersQuery={purchaseOrdersQuery}
        canViewPurchasing={canViewPurchasing}
        salesOrdersQuery={salesOrdersQuery}
        canViewSales={canViewSales}
      />
    </div>
  );
}

export { DashboardPage };
