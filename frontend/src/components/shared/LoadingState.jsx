import { Loader2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

function LoadingState({
  variant = "spinner",
  label = "Loading data...",
  rows = 5,
  className,
}) {
  if (variant === "table") {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label={label}
        className={cn("space-y-3 rounded-lg border border-border bg-card p-4", className)}
      >
        <Skeleton className="h-9 w-full" />
        {Array.from({ length: rows }).map((_, index) => (
          <Skeleton key={index} className="h-11 w-full" />
        ))}
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  if (variant === "cards") {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label={label}
        className={cn("grid gap-4 sm:grid-cols-2 lg:grid-cols-4", className)}
      >
        {Array.from({ length: rows }).map((_, index) => (
          <Skeleton key={index} className="h-28 w-full rounded-lg" />
        ))}
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-col items-center justify-center gap-3 py-12 text-muted-foreground",
        className
      )}
    >
      <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
      <p className="text-sm">{label}</p>
    </div>
  );
}

export { LoadingState };
