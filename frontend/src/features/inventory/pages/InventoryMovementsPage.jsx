import { useState } from "react";
import { ArrowLeftRight, Eye, Lock, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable } from "@/components/shared/DataTable";
import { EmptyState } from "@/components/shared/EmptyState";
import { FilterBar } from "@/components/shared/FilterBar";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { useProducts } from "@/features/catalogue/catalogue.queries";
import { useInventoryMovements } from "@/features/inventory/inventory.queries";
import { useWarehouses } from "@/features/warehouses/warehouses.queries";
import { useAuthStore } from "@/features/auth/auth.store";
import { hasRole } from "@/lib/permissions";
import { cn } from "@/lib/utils";

const ALLOWED_ROLES = ["Admin", "Manager", "Warehouse"];

const MOVEMENT_TYPES = [
  "RECEIPT",
  "SHIPMENT",
  "ADJUSTMENT_IN",
  "ADJUSTMENT_OUT",
  "TRANSFER_IN",
  "TRANSFER_OUT",
  "RESERVATION",
  "RESERVATION_RELEASE",
];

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

function InventoryMovementsPage() {
  const user = useAuthStore((state) => state.user);
  const canView = hasRole(user, ALLOWED_ROLES);

  const [warehouseId, setWarehouseId] = useState("all");
  const [productId, setProductId] = useState("all");
  const [type, setType] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sort, setSort] = useState("createdAt DESC");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [viewingMovement, setViewingMovement] = useState(null);

  const warehousesQuery = useWarehouses({ page: 1, limit: 50, sort: "name ASC" });
  const productsQuery = useProducts({ page: 1, limit: 50, sort: "name ASC" });

  const movementsQuery = useInventoryMovements(
    {
      page,
      limit,
      sort,
      ...(warehouseId !== "all" ? { warehouseId } : {}),
      ...(productId !== "all" ? { productId } : {}),
      ...(type !== "all" ? { type } : {}),
      ...(dateFrom ? { dateFrom } : {}),
      ...(dateTo ? { dateTo } : {}),
    },
    { enabled: canView }
  );

  const warehouses = warehousesQuery.data?.items ?? [];
  const products = productsQuery.data?.items ?? [];
  const data = movementsQuery.data;
  const items = data?.items ?? [];

  const handleResetFilters = () => {
    setWarehouseId("all");
    setProductId("all");
    setType("all");
    setDateFrom("");
    setDateTo("");
    setSort("createdAt DESC");
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    warehouseId !== "all" ||
      productId !== "all" ||
      type !== "all" ||
      dateFrom ||
      dateTo ||
      sort !== "createdAt DESC"
  );

  const columns = [
    {
      id: "createdAt",
      header: "Timestamp",
      cell: (row) => (
        <span className="text-xs text-muted-foreground tabular-nums">
          {formatDateTime(row.createdAt)}
        </span>
      ),
    },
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
          <p className="font-mono text-xs text-muted-foreground">
            {row.productSku || "—"}
          </p>
        </div>
      ),
    },
    {
      id: "warehouseName",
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
    {
      id: "actorName",
      header: "Recorded By",
      cell: (row) => (
        <span className="text-muted-foreground">{row.actorName || "—"}</span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Movements"
        description="Read-only immutable stock movement ledger."
        actions={
          canView ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => movementsQuery.refetch()}
              disabled={movementsQuery.isFetching}
            >
              <RefreshCw
                className={cn("h-4 w-4", movementsQuery.isFetching && "animate-spin")}
                aria-hidden="true"
              />
              <span>{movementsQuery.isFetching ? "Refreshing..." : "Refresh"}</span>
            </Button>
          ) : null
        }
      />

      {!canView ? (
        <EmptyState
          icon={Lock}
          title="Movement history restricted"
          description="Inventory movement records are accessible to Admin, Manager, and Warehouse roles."
        />
      ) : (
        <>
          <FilterBar hasActiveFilters={hasActiveFilters} onReset={handleResetFilters}>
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
              value={type}
              onValueChange={(val) => {
                setType(val);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter by movement type" className="w-full sm:w-44">
                <SelectValue placeholder="All types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                {MOVEMENT_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t.replaceAll("_", " ")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              aria-label="Date from"
              className="w-full sm:w-36"
            />

            <Input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              aria-label="Date to"
              className="w-full sm:w-36"
            />

            <Select
              value={sort}
              onValueChange={(val) => {
                setSort(val);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Sort movements" className="w-full sm:w-44">
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="createdAt DESC">Newest first</SelectItem>
                <SelectItem value="createdAt ASC">Oldest first</SelectItem>
                <SelectItem value="quantity DESC">Quantity (High–Low)</SelectItem>
                <SelectItem value="type ASC">Type (A–Z)</SelectItem>
              </SelectContent>
            </Select>
          </FilterBar>

          <DataTable
            columns={columns}
            data={items}
            isLoading={movementsQuery.isPending}
            error={movementsQuery.isError ? movementsQuery.error?.message : null}
            onRetry={movementsQuery.refetch}
            emptyTitle={hasActiveFilters ? "No matching movements" : "No inventory movements yet"}
            emptyDescription={
              hasActiveFilters
                ? "Try adjusting your filter or date range criteria."
                : "Immutable stock movement records will appear here once transactions occur."
            }
            renderRowActions={(row) => (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setViewingMovement(row)}
                aria-label={`View movement ${row.id}`}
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

          <Dialog
            open={Boolean(viewingMovement)}
            onOpenChange={(open) => {
              if (!open) setViewingMovement(null);
            }}
          >
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <ArrowLeftRight className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>Movement Details</span>
                </DialogTitle>
                <DialogDescription>
                  Immutable stock ledger entry
                </DialogDescription>
              </DialogHeader>
              <dl className="space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Type
                  </dt>
                  <dd>
                    <StatusBadge
                      variant={MOVEMENT_TYPE_VARIANTS[viewingMovement?.type] || "neutral"}
                      label={viewingMovement?.type?.replaceAll("_", " ") || "Unknown"}
                    />
                  </dd>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Product
                    </dt>
                    <dd className="mt-1 font-medium text-foreground">
                      {viewingMovement?.productName || "—"}
                    </dd>
                    <dd className="font-mono text-xs text-muted-foreground">
                      {viewingMovement?.productSku || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Warehouse / Qty
                    </dt>
                    <dd className="mt-1 text-foreground">
                      {viewingMovement?.warehouseName || "—"}
                    </dd>
                    <dd className="tabular-nums font-medium text-foreground">
                      {viewingMovement?.quantity}
                    </dd>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Actor
                    </dt>
                    <dd className="mt-1 text-foreground">
                      {viewingMovement?.actorName || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Timestamp
                    </dt>
                    <dd className="mt-1 tabular-nums text-foreground">
                      {formatDateTime(viewingMovement?.createdAt)}
                    </dd>
                  </div>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Source Reference
                  </dt>
                  <dd className="mt-1 font-mono text-xs text-foreground">
                    {viewingMovement?.sourceType
                      ? `${viewingMovement.sourceType}${viewingMovement.sourceId ? ` (${viewingMovement.sourceId})` : ""}`
                      : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Notes
                  </dt>
                  <dd className="mt-1 text-foreground">
                    {viewingMovement?.notes || "No notes recorded."}
                  </dd>
                </div>
              </dl>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}

export { InventoryMovementsPage };
