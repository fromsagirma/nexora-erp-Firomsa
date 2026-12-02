import { FlaskConical, Server } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/StatusBadge";

function WorkflowModeBanner({ mode, onModeChange }) {
  const isDemo = mode === "demo";

  return (
    <Alert variant={isDemo ? "warning" : "info"} className="items-center justify-between">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <AlertTitle>
            {isDemo ? "Demo Mode (Simulated)" : "Live API Mode"}
          </AlertTitle>
          <StatusBadge
            variant={isDemo ? "warning" : "info"}
            label={isDemo ? "Simulated data" : "Backend connected"}
          />
        </div>
        <AlertDescription>
          {isDemo
            ? "All balances, adjustments, and transfers are simulated in-memory for UI preview. No backend requests are sent."
            : "Connected to the Nexora backend API. Note: backend runtime verification is pending Phase 9A-Fix test database reconciliation."}
        </AlertDescription>
      </div>
      {onModeChange ? (
        <div className="mt-3 shrink-0 sm:mt-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onModeChange(isDemo ? "real" : "demo")}
          >
            {isDemo ? (
              <>
                <Server className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Switch to Live API</span>
              </>
            ) : (
              <>
                <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Preview Demo Mode</span>
              </>
            )}
          </Button>
        </div>
      ) : null}
    </Alert>
  );
}

export { WorkflowModeBanner };
