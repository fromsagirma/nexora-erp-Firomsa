import { useState } from "react";
import { Pencil, Plus, Power, ShieldAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable } from "@/components/shared/DataTable";
import { EmptyState } from "@/components/shared/EmptyState";
import { FilterBar } from "@/components/shared/FilterBar";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchInput } from "@/components/shared/SearchInput";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { useAuthStore } from "@/features/auth/auth.store";
import { UserFormDialog } from "@/features/users/components/UserFormDialog";
import { USER_ROLES } from "@/features/users/schemas/user.schema";
import { useUpdateUserStatus, useUsers } from "@/features/users/users.queries";
import { useDebounce } from "@/hooks/useDebounce";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";

function UsersPage() {
  const currentUser = useAuthStore((state) => state.user);
  const isAdmin = hasPermission(currentUser, PERMISSIONS.USERS_VIEW);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [togglingUser, setTogglingUser] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [actionError, setActionError] = useState(null);

  const debouncedSearch = useDebounce(search, 300);

  const usersQuery = useUsers(
    {
      page,
      limit,
      ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
      ...(roleFilter !== "all" ? { role: roleFilter } : {}),
      ...(statusFilter !== "all" ? { isActive: statusFilter } : {}),
    },
    { enabled: isAdmin }
  );

  const statusMutation = useUpdateUserStatus();

  if (!isAdmin) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="Admin access required"
        description="Only administrators can manage employee accounts and role assignments."
      />
    );
  }

  const data = usersQuery.data;
  const items = data?.items ?? [];

  const handleToggleStatus = async () => {
    if (!togglingUser) return;
    setActionError(null);
    setFeedback(null);
    try {
      const res = await statusMutation.mutateAsync({
        id: togglingUser.id,
        isActive: !togglingUser.isActive,
      });
      setFeedback(res?.message || "Employee status updated.");
      setTogglingUser(null);
    } catch (err) {
      setActionError(err?.message || "Unable to update employee status.");
      setTogglingUser(null);
    }
  };

  const columns = [
    {
      id: "fullName",
      header: "Employee",
      cell: (row) => (
        <div>
          <span className="font-medium text-foreground">{row.fullName}</span>
          <p className="text-xs text-muted-foreground">{row.email}</p>
        </div>
      ),
    },
    {
      id: "role",
      header: "Role",
      cell: (row) => <Badge variant="outline">{row.role}</Badge>,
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
        title="Users"
        description="Manage employee accounts, role assignments, and active status."
        actions={
          <Button
            type="button"
            onClick={() => {
              setEditingUser(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New employee</span>
          </Button>
        }
      />

      {feedback ? (
        <Alert>
          <AlertTitle>Employee updated</AlertTitle>
          <AlertDescription>{feedback}</AlertDescription>
        </Alert>
      ) : null}

      {actionError ? (
        <Alert variant="destructive">
          <AlertTitle>Action failed</AlertTitle>
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      ) : null}

      <FilterBar
        hasActiveFilters={Boolean(search || roleFilter !== "all" || statusFilter !== "all")}
        onReset={() => {
          setSearch("");
          setRoleFilter("all");
          setStatusFilter("all");
          setPage(1);
        }}
      >
        <SearchInput
          value={search}
          onChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          placeholder="Search name or email..."
          ariaLabel="Search employees"
          className="w-full sm:w-64"
        />
        <Select
          value={roleFilter}
          onValueChange={(val) => {
            setRoleFilter(val);
            setPage(1);
          }}
        >
          <SelectTrigger aria-label="Filter by role" className="w-full sm:w-36">
            <SelectValue placeholder="All roles" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All roles</SelectItem>
            {USER_ROLES.map((r) => (
              <SelectItem key={r} value={r}>
                {r}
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
      </FilterBar>

      <DataTable
        columns={columns}
        data={items}
        isLoading={usersQuery.isPending}
        error={usersQuery.error}
        onRetry={usersQuery.refetch}
        emptyTitle="No employees found"
        emptyDescription="Create an employee account or adjust your search filters."
        renderRowActions={(row) => (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" aria-label={`Actions for ${row.fullName}`}>
                Actions
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onClick={() => {
                  setEditingUser(row);
                  setFormOpen(true);
                }}
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
                <span>Edit employee</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={row.id === currentUser?.id && row.isActive}
                onClick={() => setTogglingUser(row)}
              >
                <Power className="h-4 w-4" aria-hidden="true" />
                <span>{row.isActive ? "Deactivate" : "Activate"}</span>
              </DropdownMenuItem>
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

      <UserFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        user={editingUser}
        onSuccess={(msg) => {
          setActionError(null);
          setFeedback(msg);
        }}
      />

      <ConfirmDialog
        open={Boolean(togglingUser)}
        onOpenChange={(open) => {
          if (!open) setTogglingUser(null);
        }}
        title={togglingUser?.isActive ? "Deactivate employee?" : "Activate employee?"}
        description={
          togglingUser?.isActive
            ? `${togglingUser?.fullName} will no longer be able to sign in.`
            : `${togglingUser?.fullName} will be granted access again.`
        }
        confirmLabel={togglingUser?.isActive ? "Deactivate" : "Activate"}
        variant={togglingUser?.isActive ? "destructive" : "default"}
        isConfirming={statusMutation.isPending}
        onConfirm={handleToggleStatus}
      />
    </div>
  );
}

export { UsersPage };
