import { RefreshCw } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function ErrorState({
  title = "Something went wrong",
  message = "Unable to load the requested information. Please try again.",
  onRetry,
  retryLabel = "Try again",
  className,
}) {
  return (
    <Alert variant="destructive" className={cn("items-center justify-between", className)}>
      <div className="space-y-1">
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription>{message}</AlertDescription>
      </div>
      {onRetry ? (
        <div className="mt-3 sm:mt-0">
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {retryLabel}
          </Button>
        </div>
      ) : null}
    </Alert>
  );
}

export { ErrorState };
