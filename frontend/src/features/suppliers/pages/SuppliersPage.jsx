import { useState } from "react";
import { Eye, Pencil, Plus, Truck } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
import { WorkflowModeBanner } from "@/features/inventory/components/WorkflowModeBanner";
import { SupplierFormDialog } from "@/features/suppliers/components/SupplierFormDialog";
import { useSuppliers } from "@/features/suppliers/suppliers.queries";
import { useDebounce } from "@/hooks/useDebounce";
import { Can } from "@/features/auth/components/Can";
import { PERMISSIONS } from "@/lib/permissions";
import { useUiStore } from "@/store/ui.store";

function SuppliersPage() {
  const mode = useUiStore((state) => state.workflowMode);
  const setMode = useUiStore((state) => state.setWorkflowMode);
  const isDemo = mode === "demo";

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sort, setSort] = useState("name ASC");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [formOpen, setFormOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [viewingSupplier, setViewingSupplier] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const debouncedSearch = useDebounce(search, 300);

  const suppliersQuery = useSuppliers(mode, {
    page,
    limit,
    sort,
    ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
    ...(statusFilter !== "all" ? { isActive: statusFilter } : {}),
  });

  const data = suppliersQuery.data;
  const items = data?.items ?? [];

  const columns = [
    {
      id: "name",
      header: "Supplier",
      cell: (row) => (
        <div className="flex items-center gap-2">
          <span className="font-medium text-foreground">{row.name}</span>
          {row.isSimulated ? (
            <Badge variant="outline" className="text-[10px]">
              Simulated
            </Badge>
          ) : null}
        </div>
      ),
    },
    {
      id: "email",
      header: "Email",
      cell: (row) => (
        <span className="text-muted-foreground">{row.email || "—"}</span>
      ),
    },
    {
      id: "phone",
      header: "Phone",
      cell: (row) => (
        <span className="text-muted-foreground tabular-nums">{row.phone || "—"}</span>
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
  ];

  const hasActiveFilters = Boolean(search || statusFilter !== "all" || sort !== "name ASC");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Suppliers"
        description="Manage vendor records and active supplier contacts."
        actions={
          <Can permission={PERMISSIONS.SUPPLIERS_MANAGE}>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditingSupplier(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Supplier</span>
            </Button>
          </Can>
        }
      />

      <WorkflowModeBanner
        mode={mode}
        onModeChange={(nextMode) => {
          setMode(nextMode);
          setFeedback(null);
        }}
      />

      <>
          {feedback ? (
            <Alert variant="info">
              <AlertTitle>{isDemo ? "Simulated update" : "Supplier updated"}</AlertTitle>
              <AlertDescription>{feedback}</AlertDescription>
            </Alert>
          ) : null}

          <FilterBar
            hasActiveFilters={hasActiveFilters}
            onReset={() => {
              setSearch("");
              setStatusFilter("all");
              setSort("name ASC");
              setPage(1);
            }}
          >
            <SearchInput
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search supplier, email, phone..."
              ariaLabel="Search suppliers"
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
              <SelectTrigger aria-label="Sort suppliers" className="w-full sm:w-44">
                <SelectValue />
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
            isLoading={suppliersQuery.isPending}
            error={suppliersQuery.error}
            onRetry={suppliersQuery.refetch}
            emptyTitle="No suppliers found"
            emptyDescription="Try adjusting your search or create a supplier."
            renderRowActions={(row) => (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" aria-label={`Actions for ${row.name}`}>
                    Actions
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setViewingSupplier(row)}>
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    <span>View details</span>
                  </DropdownMenuItem>
                  <Can permission={PERMISSIONS.SUPPLIERS_MANAGE}>
                    <DropdownMenuItem
                      onClick={() => {
                        setEditingSupplier(row);
                        setFormOpen(true);
                      }}
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      <span>Edit supplier</span>
                    </DropdownMenuItem>
                  </Can>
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

          <SupplierFormDialog
            open={formOpen}
            onOpenChange={setFormOpen}
            mode={mode}
            supplier={editingSupplier}
            onSuccess={(msg) => setFeedback(msg)}
          />

          <Dialog
            open={Boolean(viewingSupplier)}
            onOpenChange={(open) => {
              if (!open) setViewingSupplier(null);
            }}
          >
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Truck className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>{viewingSupplier?.name}</span>
                </DialogTitle>
                <DialogDescription>Supplier details</DialogDescription>
              </DialogHeader>
              <dl className="space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Status
                  </dt>
                  <dd>
                    <StatusBadge
                      status={viewingSupplier?.isActive ? "active" : "inactive"}
                      label={viewingSupplier?.isActive ? "Active" : "Inactive"}
                    />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Email
                  </dt>
                  <dd className="mt-1 text-foreground">{viewingSupplier?.email || "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Phone
                  </dt>
                  <dd className="mt-1 tabular-nums text-foreground">{viewingSupplier?.phone || "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Address
                  </dt>
                  <dd className="mt-1 text-foreground">{viewingSupplier?.address || "—"}</dd>
                </div>
              </dl>
            </DialogContent>
          </Dialog>
        </>
    </div>
  );
}

export { SuppliersPage };
