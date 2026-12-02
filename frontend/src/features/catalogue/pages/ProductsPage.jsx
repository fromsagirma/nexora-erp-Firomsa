import { useState } from "react";
import { Boxes, Eye, Pencil, Plus, Power, Trash2 } from "lucide-react";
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
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable } from "@/components/shared/DataTable";
import { FilterBar } from "@/components/shared/FilterBar";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchInput } from "@/components/shared/SearchInput";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { ProductFormDialog } from "@/features/catalogue/components/ProductFormDialog";
import {
  useCategories,
  useProducts,
  useUpdateProductStatus,
} from "@/features/catalogue/catalogue.queries";
import { useAuthStore } from "@/features/auth/auth.store";
import { useDebounce } from "@/hooks/useDebounce";
import { hasRole } from "@/lib/permissions";

const MANAGE_ROLES = ["Admin", "Manager"];

function formatPrice(value) {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return value ?? "0.00";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

function formatDate(iso) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(iso));
}

function ProductsPage() {
  const user = useAuthStore((state) => state.user);
  const canManage = hasRole(user, MANAGE_ROLES);

  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sort, setSort] = useState("name ASC");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [viewingProduct, setViewingProduct] = useState(null);
  const [statusTarget, setStatusTarget] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const debouncedSearch = useDebounce(search, 300);

  const categoriesQuery = useCategories({
    page: 1,
    limit: 50,
    sort: "name ASC",
  });
  const categories = categoriesQuery.data?.items ?? [];

  const productsQuery = useProducts({
    page,
    limit,
    sort,
    ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
    ...(categoryId !== "all" ? { categoryId } : {}),
    ...(statusFilter !== "all" ? { isActive: statusFilter } : {}),
  });

  const statusMutation = useUpdateProductStatus();

  const data = productsQuery.data;
  const items = data?.items ?? [];

  const handleOpenCreate = () => {
    setEditingProduct(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (product) => {
    setEditingProduct(product);
    setFormOpen(true);
  };

  const handleConfirmStatusChange = async () => {
    if (!statusTarget) return;
    const nextActive = !statusTarget.isActive;
    try {
      const response = await statusMutation.mutateAsync({
        id: statusTarget.id,
        isActive: nextActive,
      });
      setStatusTarget(null);
      setFeedback({
        variant: "success",
        title: "Status updated",
        message:
          response?.message ||
          `Product "${statusTarget.name}" is now ${nextActive ? "active" : "inactive"}.`,
      });
    } catch (error) {
      setStatusTarget(null);
      setFeedback({
        variant: "destructive",
        title: "Status update failed",
        message: error?.message || "Unable to update product status.",
      });
    }
  };

  const handleResetFilters = () => {
    setSearch("");
    setCategoryId("all");
    setStatusFilter("all");
    setSort("name ASC");
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    search || categoryId !== "all" || statusFilter !== "all" || sort !== "name ASC"
  );

  const columns = [
    {
      id: "sku",
      header: "SKU",
      cell: (row) => (
        <span className="font-mono text-xs text-muted-foreground">{row.sku}</span>
      ),
    },
    {
      id: "name",
      header: "Product",
      cell: (row) => (
        <div className="min-w-0 max-w-xs">
          <p className="truncate font-medium text-foreground">{row.name}</p>
          {row.description ? (
            <p className="truncate text-xs text-muted-foreground">
              {row.description}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      id: "category",
      header: "Category",
      cell: (row) => (
        <span className="text-foreground">{row.category?.name || "—"}</span>
      ),
    },
    {
      id: "unit",
      header: "Unit",
      accessorKey: "unit",
    },
    {
      id: "unitPrice",
      header: "Unit Price",
      align: "right",
      cellClassName: "tabular-nums font-medium",
      cell: (row) => formatPrice(row.unitPrice),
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Products"
        description="Manage SKUs, pricing, units, and product lifecycle status."
        actions={
          canManage ? (
            <Button type="button" size="sm" onClick={handleOpenCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Product</span>
            </Button>
          ) : null
        }
      />

      {feedback ? (
        <Alert variant={feedback.variant}>
          <AlertTitle>{feedback.title}</AlertTitle>
          <AlertDescription>{feedback.message}</AlertDescription>
        </Alert>
      ) : null}

      <FilterBar hasActiveFilters={hasActiveFilters} onReset={handleResetFilters}>
        <SearchInput
          value={search}
          onChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          placeholder="Search name, SKU, description..."
          ariaLabel="Search products"
          className="w-full sm:w-64"
        />

        <Select
          value={categoryId}
          onValueChange={(val) => {
            setCategoryId(val);
            setPage(1);
          }}
        >
          <SelectTrigger aria-label="Filter by category" className="w-full sm:w-44">
            <SelectValue placeholder="All categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {categories.map((cat) => (
              <SelectItem key={cat.id} value={cat.id}>
                {cat.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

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
          <SelectTrigger aria-label="Sort products" className="w-full sm:w-44">
            <SelectValue placeholder="Sort by" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="name ASC">Name (A–Z)</SelectItem>
            <SelectItem value="name DESC">Name (Z–A)</SelectItem>
            <SelectItem value="sku ASC">SKU (A–Z)</SelectItem>
            <SelectItem value="unitPrice ASC">Price (Low–High)</SelectItem>
            <SelectItem value="unitPrice DESC">Price (High–Low)</SelectItem>
            <SelectItem value="createdAt DESC">Newest first</SelectItem>
          </SelectContent>
        </Select>
      </FilterBar>

      <DataTable
        columns={columns}
        data={items}
        isLoading={productsQuery.isPending}
        error={productsQuery.isError ? productsQuery.error?.message : null}
        onRetry={productsQuery.refetch}
        emptyTitle={hasActiveFilters ? "No matching products" : "No products found"}
        emptyDescription={
          hasActiveFilters
            ? "Try adjusting your search or filter criteria."
            : "Create your first product SKU to populate the catalogue."
        }
        emptyAction={
          !hasActiveFilters && canManage ? (
            <Button type="button" size="sm" onClick={handleOpenCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Product</span>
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
              <DropdownMenuItem onClick={() => setViewingProduct(row)}>
                <Eye className="h-4 w-4" aria-hidden="true" />
                <span>View details</span>
              </DropdownMenuItem>
              {canManage ? (
                <>
                  <DropdownMenuItem onClick={() => handleOpenEdit(row)}>
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                    <span>Edit product</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setStatusTarget(row)}>
                    <Power className="h-4 w-4" aria-hidden="true" />
                    <span>{row.isActive ? "Deactivate" : "Activate"}</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem disabled>
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>Delete unavailable (use Deactivate)</span>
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

      <ProductFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        product={editingProduct}
        onSuccess={(message) =>
          setFeedback({ variant: "success", title: "Success", message })
        }
      />

      <ConfirmDialog
        open={Boolean(statusTarget)}
        onOpenChange={(open) => {
          if (!open) setStatusTarget(null);
        }}
        title={
          statusTarget?.isActive ? "Deactivate product?" : "Activate product?"
        }
        description={
          statusTarget?.isActive
            ? `Deactivating "${statusTarget?.name}" (${statusTarget?.sku}) marks it inactive across the catalogue.`
            : `Activating "${statusTarget?.name}" (${statusTarget?.sku}) makes it active across the catalogue.`
        }
        confirmLabel={statusTarget?.isActive ? "Deactivate" : "Activate"}
        variant={statusTarget?.isActive ? "destructive" : "default"}
        isConfirming={statusMutation.isPending}
        onConfirm={handleConfirmStatusChange}
      />

      <Dialog
        open={Boolean(viewingProduct)}
        onOpenChange={(open) => {
          if (!open) setViewingProduct(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Boxes className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{viewingProduct?.name}</span>
            </DialogTitle>
            <DialogDescription>
              SKU: {viewingProduct?.sku}
            </DialogDescription>
          </DialogHeader>
          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Status
              </dt>
              <dd>
                <StatusBadge
                  status={viewingProduct?.isActive ? "active" : "inactive"}
                  label={viewingProduct?.isActive ? "Active" : "Inactive"}
                />
              </dd>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Category
                </dt>
                <dd className="mt-1 text-foreground">
                  {viewingProduct?.category?.name || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Unit / Price
                </dt>
                <dd className="mt-1 tabular-nums text-foreground">
                  {viewingProduct?.unit || "piece"} &bull;{" "}
                  {formatPrice(viewingProduct?.unitPrice)}
                </dd>
              </div>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Description
              </dt>
              <dd className="mt-1 text-foreground">
                {viewingProduct?.description || "No description provided."}
              </dd>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Created
                </dt>
                <dd className="mt-1 tabular-nums text-foreground">
                  {formatDate(viewingProduct?.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Updated
                </dt>
                <dd className="mt-1 tabular-nums text-foreground">
                  {formatDate(viewingProduct?.updatedAt)}
                </dd>
              </div>
            </div>
          </dl>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export { ProductsPage };
