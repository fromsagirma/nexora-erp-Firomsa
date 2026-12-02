import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { cn } from "@/lib/utils";

function SummaryCard({
  title,
  icon: Icon,
  value,
  subtitle,
  isLoading = false,
  isError = false,
  errorMessage,
  onRetry,
  unavailable = false,
  unavailableLabel = "Not connected",
  unavailableDescription = "Backend endpoint not yet available.",
  className,
}) {
  return (
    <Card className={cn("flex flex-col justify-between", className)}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>
        {Icon ? (
          <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        ) : null}
      </CardHeader>

      <CardContent className="space-y-2">
        {unavailable ? (
          <div className="space-y-1.5">
            <StatusBadge status="neutral" label={unavailableLabel} />
            <p className="text-xs text-muted-foreground">
              {unavailableDescription}
            </p>
          </div>
        ) : isLoading ? (
          <div className="space-y-2" role="status" aria-label={`Loading ${title}`}>
            <Skeleton className="h-8 w-20" />
            <Skeleton className="h-3.5 w-32" />
          </div>
        ) : isError ? (
          <div className="space-y-2">
            <StatusBadge status="destructive" label="Load failed" />
            <p className="text-xs text-destructive">
              {errorMessage || "Unable to load metric."}
            </p>
            {onRetry ? (
              <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Retry
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <p className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
              {value !== null && value !== undefined ? value.toLocaleString() : "—"}
            </p>
            {subtitle ? (
              <p className="text-xs text-muted-foreground">{subtitle}</p>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export { SummaryCard };
