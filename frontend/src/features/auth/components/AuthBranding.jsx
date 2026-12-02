import { Boxes } from "lucide-react";

function AuthBranding() {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
        <Boxes className="h-5 w-5" aria-hidden="true" />
      </div>
      <div>
        <p className="text-base font-semibold tracking-tight text-foreground">
          Nexora ERP
        </p>
        <p className="text-xs text-muted-foreground">
          Supply Chain &amp; Inventory Operations
        </p>
      </div>
    </div>
  );
}

export { AuthBranding };
