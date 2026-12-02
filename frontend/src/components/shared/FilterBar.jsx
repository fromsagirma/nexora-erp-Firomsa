import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function FilterBar({
  children,
  onReset,
  hasActiveFilters = false,
  resetLabel = "Reset filters",
  actions,
  className,
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-lg border border-border bg-card p-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between",
        className
      )}
    >
      <div className="flex flex-1 flex-wrap items-center gap-2.5">{children}</div>
      {(hasActiveFilters && onReset) || actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {hasActiveFilters && onReset ? (
            <Button type="button" variant="ghost" size="sm" onClick={onReset}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {resetLabel}
            </Button>
          ) : null}
          {actions}
        </div>
      ) : null}
    </div>
  );
}

export { FilterBar };
