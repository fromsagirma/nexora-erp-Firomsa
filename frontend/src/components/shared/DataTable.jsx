import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { Pagination } from "@/components/shared/Pagination";
import { cn } from "@/lib/utils";

const ALIGN_CLASSES = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
};

function DataTable({
  columns = [],
  data = [],
  getRowId = (row, index) => row?.id ?? index,
  isLoading = false,
  error = null,
  onRetry,
  emptyTitle = "No records found",
  emptyDescription = "There are no items matching your current criteria.",
  emptyAction,
  renderRowActions,
  onRowClick,
  sortBy,
  sortOrder,
  onSortChange,
  pagination,
  className,
}) {
  if (isLoading) {
    return <LoadingState variant="table" className={className} />;
  }

  if (error) {
    return (
      <ErrorState
        message={typeof error === "string" ? error : error?.message}
        onRetry={onRetry}
        className={className}
      />
    );
  }

  if (!data || data.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
        className={className}
      />
    );
  }

  const handleSort = (column) => {
    if (!column.sortable || !onSortChange) return;
    const key = column.id || column.accessorKey;
    const nextOrder =
      sortBy === key && sortOrder === "asc" ? "desc" : "asc";
    onSortChange(key, nextOrder);
  };

  return (
    <div
      className={cn(
        "overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-sm",
        className
      )}
    >
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {columns.map((column) => {
              const key = column.id || column.accessorKey;
              const isSorted = sortBy === key;
              const alignClass = ALIGN_CLASSES[column.align] || ALIGN_CLASSES.left;

              return (
                <TableHead
                  key={key}
                  className={cn(alignClass, column.headerClassName)}
                >
                  {column.sortable && onSortChange ? (
                    <button
                      type="button"
                      onClick={() => handleSort(column)}
                      className="inline-flex items-center gap-1.5 rounded-sm font-medium uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span>{column.header}</span>
                      {isSorted ? (
                        sortOrder === "asc" ? (
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                      )}
                    </button>
                  ) : (
                    column.header
                  )}
                </TableHead>
              );
            })}
            {renderRowActions ? (
              <TableHead className="text-right">
                <span className="sr-only">Actions</span>
              </TableHead>
            ) : null}
          </TableRow>
        </TableHeader>

        <TableBody>
          {data.map((row, rowIndex) => {
            const rowId = getRowId(row, rowIndex);
            return (
              <TableRow
                key={rowId}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn(onRowClick && "cursor-pointer")}
              >
                {columns.map((column) => {
                  const key = column.id || column.accessorKey;
                  const alignClass = ALIGN_CLASSES[column.align] || ALIGN_CLASSES.left;
                  const value = column.accessorKey ? row?.[column.accessorKey] : undefined;

                  return (
                    <TableCell
                      key={key}
                      className={cn(alignClass, column.cellClassName)}
                    >
                      {column.cell ? column.cell(row, rowIndex) : value ?? "—"}
                    </TableCell>
                  );
                })}
                {renderRowActions ? (
                  <TableCell
                    className="text-right"
                    onClick={(event) => event.stopPropagation()}
                  >
                    {renderRowActions(row)}
                  </TableCell>
                ) : null}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      {pagination ? <Pagination {...pagination} /> : null}
    </div>
  );
}

export { DataTable };
