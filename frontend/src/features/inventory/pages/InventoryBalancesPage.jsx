import { useState } from "react";
import { Download, RefreshCw } from "lucide-react";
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
import { useProducts } from "@/features/catalogue/catalogue.queries";
import { useInventoryBalances } from "@/features/inventory/inventory.queries";
import { useWarehouses } from "@/features/warehouses/warehouses.queries";
import { useDebounce } from "@/hooks/useDebounce";
import { Can } from "@/features/auth/components/Can";
import { PERMISSIONS } from "@/lib/permissions";
import { downloadCsvReport } from "@/lib/downloadCsv";
import { cn } from "@/lib/utils";

function formatDateTime(iso) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function InventoryBalancesPage() {
  const [search, setSearch] = useState("");
  const [warehouseId, setWarehouseId] = useState("all");
  const [productId, setProductId] = useState("all");
  const [sort, setSort] = useState("productName ASC");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const debouncedSearch = useDebounce(search, 300);

  const warehousesQuery = useWarehouses({ page: 1, limit: 50, sort: "name ASC" });
  const productsQuery = useProducts({ page: 1, limit: 50, sort: "name ASC" });

  const balancesQuery = useInventoryBalances({
    page,
    limit,
    sort,
    ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
    ...(warehouseId !== "all" ? { warehouseId } : {}),
    ...(productId !== "all" ? { productId } : {}),
  });

  const warehouses = warehousesQuery.data?.items ?? [];
  const products = productsQuery.data?.items ?? [];
  const data = balancesQuery.data;
  const items = data?.items ?? [];

  const handleResetFilters = () => {
    setSearch("");
    setWarehouseId("all");
    setProductId("all");
    setSort("productName ASC");
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    search || warehouseId !== "all" || productId !== "all" || sort !== "productName ASC"
  );

  const columns = [
    {
      id: "sku",
      header: "SKU",
      cell: (row) => (
        <span className="font-mono text-xs text-muted-foreground">
          {row.productSku || "—"}
        </span>
      ),
    },
    {
      id: "productName",
      header: "Product",
      cell: (row) => (
        <span className="font-medium text-foreground">{row.productName || "—"}</span>
      ),
    },
    {
      id: "warehouseName",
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
    {
      id: "updatedAt",
      header: "Last Updated",
      cell: (row) => (
        <span className="text-xs text-muted-foreground tabular-nums">
          {formatDateTime(row.updatedAt)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Balances"
        description="Read-only inventory quantities across warehouses."
        actions={
          <div className="flex items-center gap-2">
            <Can permission={PERMISSIONS.REPORTS_STOCK_EXPORT}>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  downloadCsvReport(
                    "/reports/stock/csv",
                    warehouseId !== "all" ? { warehouseId } : {},
                    "stock-report.csv"
                  )
                }
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Export CSV</span>
              </Button>
            </Can>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => balancesQuery.refetch()}
              disabled={balancesQuery.isFetching}
            >
              <RefreshCw
                className={cn("h-4 w-4", balancesQuery.isFetching && "animate-spin")}
                aria-hidden="true"
              />
              <span>{balancesQuery.isFetching ? "Refreshing..." : "Refresh"}</span>
            </Button>
          </div>
        }
      />

      <FilterBar hasActiveFilters={hasActiveFilters} onReset={handleResetFilters}>
        <SearchInput
          value={search}
          onChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          placeholder="Search product or SKU..."
          ariaLabel="Search stock balances"
          className="w-full sm:w-60"
        />

        <Select
          value={warehouseId}
          onValueChange={(val) => {
            setWarehouseId(val);
            setPage(1);
          }}
        >
          <SelectTrigger aria-label="Filter by warehouse" className="w-full sm:w-44">
            <SelectValue placeholder="All warehouses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All warehouses</SelectItem>
            {warehouses.map((w) => (
              <SelectItem key={w.id} value={w.id}>
                {w.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={productId}
          onValueChange={(val) => {
            setProductId(val);
            setPage(1);
          }}
        >
          <SelectTrigger aria-label="Filter by product" className="w-full sm:w-48">
            <SelectValue placeholder="All products" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All products</SelectItem>
            {products.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name} ({p.sku})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={sort}
          onValueChange={(val) => {
            setSort(val);
            setPage(1);
          }}
        >
          <SelectTrigger aria-label="Sort stock balances" className="w-full sm:w-44">
            <SelectValue placeholder="Sort by" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="productName ASC">Product (A–Z)</SelectItem>
            <SelectItem value="productName DESC">Product (Z–A)</SelectItem>
            <SelectItem value="warehouseName ASC">Warehouse (A–Z)</SelectItem>
            <SelectItem value="onHand DESC">On Hand (High–Low)</SelectItem>
            <SelectItem value="available ASC">Available (Low–High)</SelectItem>
            <SelectItem value="updatedAt DESC">Recently updated</SelectItem>
          </SelectContent>
        </Select>
      </FilterBar>

      <DataTable
        columns={columns}
        data={items}
        isLoading={balancesQuery.isPending}
        error={balancesQuery.isError ? balancesQuery.error?.message : null}
        onRetry={balancesQuery.refetch}
        emptyTitle={hasActiveFilters ? "No matching stock balances" : "No stock balances recorded"}
        emptyDescription={
          hasActiveFilters
            ? "Try adjusting your search or filter criteria."
            : "Stock balance records will appear here once inventory is received."
        }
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
    </div>
  );
}

export { InventoryBalancesPage };
