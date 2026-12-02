import { useState } from "react";
import { Eye, RefreshCw, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { SearchInput } from "@/components/shared/SearchInput";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { useAuditLogs } from "@/features/audit/audit.queries";
import { useAuthStore } from "@/features/auth/auth.store";
import { useDebounce } from "@/hooks/useDebounce";
import { hasRole } from "@/lib/permissions";
import { cn } from "@/lib/utils";

const ALLOWED_ROLES = ["Admin", "Manager"];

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

function AuditLogsPage() {
  const user = useAuthStore((state) => state.user);
  const canView = hasRole(user, ALLOWED_ROLES);

  const [actionFilter, setActionFilter] = useState("");
  const [entityType, setEntityType] = useState("all");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [viewingLog, setViewingLog] = useState(null);

  const debouncedAction = useDebounce(actionFilter, 300);

  const logsQuery = useAuditLogs(
    {
      page,
      limit,
      ...(debouncedAction.trim() ? { action: debouncedAction.trim() } : {}),
      ...(entityType !== "all" ? { entityType } : {}),
    },
    { enabled: canView }
  );

  if (!canView) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="Access restricted"
        description="Only Admin and Manager roles can view system audit logs."
      />
    );
  }

  const data = logsQuery.data;
  const items = data?.items ?? [];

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
      id: "action",
      header: "Action",
      cell: (row) => <StatusBadge status="info" label={row.action} />,
    },
    {
      id: "entityType",
      header: "Entity",
      cell: (row) => (
        <div>
          <span className="font-medium text-foreground">{row.entityType}</span>
          {row.entityId ? (
            <p className="font-mono text-xs text-muted-foreground">
              {row.entityId.slice(0, 8)}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      id: "actor",
      header: "Actor",
      cell: (row) => (
        <span className="text-sm text-foreground">
          {row.actor?.fullName || row.actor?.email || "System"}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Logs"
        description="Append-only security and operational audit trail."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => logsQuery.refetch()}
            disabled={logsQuery.isFetching}
          >
            <RefreshCw
              className={cn("h-4 w-4", logsQuery.isFetching && "animate-spin")}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </Button>
        }
      />

      <FilterBar
        hasActiveFilters={Boolean(actionFilter || entityType !== "all")}
        onReset={() => {
          setActionFilter("");
          setEntityType("all");
          setPage(1);
        }}
      >
        <SearchInput
          value={actionFilter}
          onChange={(val) => {
            setActionFilter(val);
            setPage(1);
          }}
          placeholder="Filter by exact action (e.g. SALES_ORDER_CONFIRMED)..."
          ariaLabel="Filter by action"
          className="w-full sm:w-72"
        />
        <Select
          value={entityType}
          onValueChange={(val) => {
            setEntityType(val);
            setPage(1);
          }}
        >
          <SelectTrigger aria-label="Filter by entity type" className="w-full sm:w-48">
            <SelectValue placeholder="All entities" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All entities</SelectItem>
            <SelectItem value="User">User</SelectItem>
            <SelectItem value="Supplier">Supplier</SelectItem>
            <SelectItem value="Customer">Customer</SelectItem>
            <SelectItem value="PurchaseOrder">PurchaseOrder</SelectItem>
            <SelectItem value="PurchaseReceipt">PurchaseReceipt</SelectItem>
            <SelectItem value="SalesOrder">SalesOrder</SelectItem>
          </SelectContent>
        </Select>
      </FilterBar>

      <DataTable
        columns={columns}
        data={items}
        isLoading={logsQuery.isPending}
        error={logsQuery.error}
        onRetry={logsQuery.refetch}
        emptyTitle="No audit events found"
        emptyDescription="Sensitive operations will appear here as they are recorded."
        renderRowActions={(row) => (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setViewingLog(row)}
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
            <span>Inspect</span>
          </Button>
        )}
        pagination={{
          page: data?.page ?? page,
          pageSize: data?.limit ?? limit,
          totalItems: data?.total ?? 0,
          totalPages: data?.pages ?? 1,
          pageSizeOptions: [20, 50, 100],
          onPageChange: setPage,
          onPageSizeChange: (nextLimit) => {
            setLimit(nextLimit);
            setPage(1);
          },
        }}
      />

      <Dialog
        open={Boolean(viewingLog)}
        onOpenChange={(open) => {
          if (!open) setViewingLog(null);
        }}
      >
        <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{viewingLog?.action}</DialogTitle>
            <DialogDescription>
              {viewingLog?.entityType} · {formatDateTime(viewingLog?.createdAt)}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 text-xs">
            <div>
              <p className="font-semibold uppercase tracking-wider text-muted-foreground">
                Before Data
              </p>
              <pre className="mt-1 overflow-x-auto rounded-md border border-border bg-muted/30 p-3 text-foreground">
                {viewingLog?.beforeData
                  ? JSON.stringify(viewingLog.beforeData, null, 2)
                  : "None"}
              </pre>
            </div>
            <div>
              <p className="font-semibold uppercase tracking-wider text-muted-foreground">
                After Data
              </p>
              <pre className="mt-1 overflow-x-auto rounded-md border border-border bg-muted/30 p-3 text-foreground">
                {viewingLog?.afterData
                  ? JSON.stringify(viewingLog.afterData, null, 2)
                  : "None"}
              </pre>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export { AuditLogsPage };
