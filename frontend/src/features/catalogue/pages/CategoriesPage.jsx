import { useState } from "react";
import { Eye, Pencil, Plus, Tags, Trash2 } from "lucide-react";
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
import { CategoryFormDialog } from "@/features/catalogue/components/CategoryFormDialog";
import { useCategories } from "@/features/catalogue/catalogue.queries";
import { useAuthStore } from "@/features/auth/auth.store";
import { useDebounce } from "@/hooks/useDebounce";
import { hasRole } from "@/lib/permissions";

const MANAGE_ROLES = ["Admin", "Manager"];

function formatDate(iso) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(iso));
}

function CategoriesPage() {
  const user = useAuthStore((state) => state.user);
  const canManage = hasRole(user, MANAGE_ROLES);

  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("name ASC");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [formOpen, setFormOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [viewingCategory, setViewingCategory] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const debouncedSearch = useDebounce(search, 300);

  const categoriesQuery = useCategories({
    page,
    limit,
    sort,
    ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
  });

  const data = categoriesQuery.data;
  const items = data?.items ?? [];

  const handleOpenCreate = () => {
    setEditingCategory(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (category) => {
    setEditingCategory(category);
    setFormOpen(true);
  };

  const handleResetFilters = () => {
    setSearch("");
    setSort("name ASC");
    setPage(1);
  };

  const columns = [
    {
      id: "name",
      header: "Category",
      cell: (row) => (
        <span className="font-medium text-foreground">{row.name}</span>
      ),
    },
    {
      id: "description",
      header: "Description",
      cell: (row) => (
        <span className="text-muted-foreground">{row.description || "—"}</span>
      ),
    },
    {
      id: "updatedAt",
      header: "Last Updated",
      cell: (row) => (
        <span className="text-muted-foreground tabular-nums">
          {formatDate(row.updatedAt)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Categories"
        description="Organize product taxonomy and catalogue groupings."
        actions={
          canManage ? (
            <Button type="button" size="sm" onClick={handleOpenCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Category</span>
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

      <FilterBar
        hasActiveFilters={Boolean(search || sort !== "name ASC")}
        onReset={handleResetFilters}
      >
        <SearchInput
          value={search}
          onChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          placeholder="Search categories..."
          ariaLabel="Search categories"
          className="w-full sm:w-64"
        />

        <Select
          value={sort}
          onValueChange={(val) => {
            setSort(val);
            setPage(1);
          }}
        >
          <SelectTrigger aria-label="Sort categories" className="w-full sm:w-44">
            <SelectValue placeholder="Sort by" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="name ASC">Name (A–Z)</SelectItem>
            <SelectItem value="name DESC">Name (Z–A)</SelectItem>
          </SelectContent>
        </Select>
      </FilterBar>

      <DataTable
        columns={columns}
        data={items}
        isLoading={categoriesQuery.isPending}
        error={categoriesQuery.isError ? categoriesQuery.error?.message : null}
        onRetry={categoriesQuery.refetch}
        emptyTitle={debouncedSearch ? "No matching categories" : "No categories found"}
        emptyDescription={
          debouncedSearch
            ? "Try adjusting your search query."
            : "Create your first product category to organize catalogue items."
        }
        emptyAction={
          !debouncedSearch && canManage ? (
            <Button type="button" size="sm" onClick={handleOpenCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Category</span>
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
              <DropdownMenuItem onClick={() => setViewingCategory(row)}>
                <Eye className="h-4 w-4" aria-hidden="true" />
                <span>View details</span>
              </DropdownMenuItem>
              {canManage ? (
                <>
                  <DropdownMenuItem onClick={() => handleOpenEdit(row)}>
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                    <span>Edit category</span>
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

      <CategoryFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        category={editingCategory}
        onSuccess={(message) => setFeedback(message)}
      />

      <Dialog
        open={Boolean(viewingCategory)}
        onOpenChange={(open) => {
          if (!open) setViewingCategory(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Tags className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{viewingCategory?.name}</span>
            </DialogTitle>
            <DialogDescription>Category details</DialogDescription>
          </DialogHeader>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Description
              </dt>
              <dd className="mt-1 text-foreground">
                {viewingCategory?.description || "No description provided."}
              </dd>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Created
                </dt>
                <dd className="mt-1 tabular-nums text-foreground">
                  {formatDate(viewingCategory?.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Updated
                </dt>
                <dd className="mt-1 tabular-nums text-foreground">
                  {formatDate(viewingCategory?.updatedAt)}
                </dd>
              </div>
            </div>
          </dl>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export { CategoriesPage };
