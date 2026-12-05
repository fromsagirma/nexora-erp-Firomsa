import { useState } from "react";
import { Eye, Pencil, Plus, Trash2, Warehouse } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { WarehouseFormDialog } from "@/features/warehouses/components/WarehouseFormDialog";
import { useWarehouses } from "@/features/warehouses/warehouses.queries";
import { useAuthStore } from "@/features/auth/auth.store";
import { useDebounce } from "@/hooks/useDebounce";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";

function formatDate(iso) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(iso));
}

function WarehousesPage() {
  const user = useAuthStore((state) => state.user);
  const canManage = hasPermission(user, PERMISSIONS.WAREHOUSES_MANAGE);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sort, setSort] = useState("name ASC");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [formOpen, setFormOpen] = useState(false);
  const [editingWarehouse, setEditingWarehouse] = useState(null);
  const [viewingWarehouse, setViewingWarehouse] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const debouncedSearch = useDebounce(search, 300);

  const warehousesQuery = useWarehouses({
    page,
    limit,
    sort,
    ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
    ...(statusFilter !== "all" ? { isActive: statusFilter } : {}),
  });

  const data = warehousesQuery.data;
  const items = data?.items ?? [];

  const handleOpenCreate = () => {
    setEditingWarehouse(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (warehouse) => {
    setEditingWarehouse(warehouse);
    setFormOpen(true);
  };

  const handleResetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setSort("name ASC");
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    search || statusFilter !== "all" || sort !== "name ASC"
  );

  const columns = [
    {
      id: "name",
      header: "Warehouse",
      cell: (row) => (
        <span className="font-medium text-foreground">{row.name}</span>
      ),
    },
    {
      id: "location",
      header: "Location",
      cell: (row) => (
        <span className="text-muted-foreground">{row.location || "—"}</span>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => (
        <StatusBadge
          status={row.isActive ? "active" : "inactive"}
          label={row.isActive ? "Active" : "Inactive"}
        />
      ),
    },
    {
      id: "createdAt",
      header: "Created",
      cell: (row) => (
        <span className="text-muted-foreground tabular-nums">
          {formatDate(row.createdAt)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Warehouses"
        description="Configure storage facilities and warehouse locations."
        actions={
          canManage ? (
            <Button type="button" size="sm" onClick={handleOpenCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Warehouse</span>
            </Button>
          ) : null
        }
      />

      {feedback ? (
        <Alert variant="success">
          <AlertTitle>Success</AlertTitle>
          <AlertDescription>{feedback}</AlertDescription>
        </Alert>
      ) : null}

      <FilterBar hasActiveFilters={hasActiveFilters} onReset={handleResetFilters}>
        <SearchInput
          value={search}
          onChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          placeholder="Search name or location..."
          ariaLabel="Search warehouses"
          className="w-full sm:w-64"
        />

        <Select
          value={statusFilter}
          onValueChange={(val) => {
            setStatusFilter(val);
            setPage(1);
          }}
        >
          <SelectTrigger aria-label="Filter by status" className="w-full sm:w-36">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="true">Active</SelectItem>
            <SelectItem value="false">Inactive</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={sort}
          onValueChange={(val) => {
            setSort(val);
            setPage(1);
          }}
        >
          <SelectTrigger aria-label="Sort warehouses" className="w-full sm:w-44">
            <SelectValue placeholder="Sort by" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="name ASC">Name (A–Z)</SelectItem>
            <SelectItem value="name DESC">Name (Z–A)</SelectItem>
            <SelectItem value="createdAt DESC">Newest first</SelectItem>
          </SelectContent>
        </Select>
      </FilterBar>

      <DataTable
        columns={columns}
        data={items}
        isLoading={warehousesQuery.isPending}
        error={warehousesQuery.isError ? warehousesQuery.error?.message : null}
        onRetry={warehousesQuery.refetch}
        emptyTitle={hasActiveFilters ? "No matching warehouses" : "No warehouses found"}
        emptyDescription={
          hasActiveFilters
            ? "Try adjusting your search or filter criteria."
            : "No warehouses have been configured yet."
        }
        emptyAction={
          !hasActiveFilters && canManage ? (
            <Button type="button" size="sm" onClick={handleOpenCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Warehouse</span>
            </Button>
          ) : null
        }
        renderRowActions={(row) => (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" aria-label={`Actions for ${row.name}`}>
                Actions
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setViewingWarehouse(row)}>
                <Eye className="h-4 w-4" aria-hidden="true" />
                <span>View details</span>
              </DropdownMenuItem>
              {canManage ? (
                <>
                  <DropdownMenuItem onClick={() => handleOpenEdit(row)}>
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                    <span>Edit warehouse</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem disabled>
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>Delete unavailable (API unsupported)</span>
                  </DropdownMenuItem>
                </>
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

      <WarehouseFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        warehouse={editingWarehouse}
        onSuccess={(message) => setFeedback(message)}
      />

      <Dialog
        open={Boolean(viewingWarehouse)}
        onOpenChange={(open) => {
          if (!open) setViewingWarehouse(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Warehouse className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{viewingWarehouse?.name}</span>
            </DialogTitle>
            <DialogDescription>Warehouse details</DialogDescription>
          </DialogHeader>
          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Status
              </dt>
              <dd>
                <StatusBadge
                  status={viewingWarehouse?.isActive ? "active" : "inactive"}
                  label={viewingWarehouse?.isActive ? "Active" : "Inactive"}
                />
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Location
              </dt>
              <dd className="mt-1 text-foreground">
                {viewingWarehouse?.location || "No location specified."}
              </dd>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Created
                </dt>
                <dd className="mt-1 tabular-nums text-foreground">
                  {formatDate(viewingWarehouse?.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Updated
                </dt>
                <dd className="mt-1 tabular-nums text-foreground">
                  {formatDate(viewingWarehouse?.updatedAt)}
                </dd>
              </div>
            </div>
          </dl>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export { WarehousesPage };
