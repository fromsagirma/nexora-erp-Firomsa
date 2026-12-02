import { forwardRef } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { alertVariants } from "@/components/ui/alert.variants";

const VARIANT_ICONS = {
  default: Info,
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  destructive: AlertCircle,
  pending: Clock,
};

const Alert = forwardRef(function Alert(
  { className, variant = "default", showIcon = true, children, ...props },
  ref
) {
  const Icon = VARIANT_ICONS[variant] ?? Info;

  return (
    <div
      ref={ref}
      role={variant === "destructive" ? "alert" : "status"}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    >
      {showIcon ? <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : null}
      <div className="flex-1 space-y-1">{children}</div>
    </div>
  );
});

const AlertTitle = forwardRef(function AlertTitle({ className, ...props }, ref) {
  return (
    <h5
      ref={ref}
      className={cn("font-medium leading-none tracking-tight", className)}
      {...props}
    />
  );
});

const AlertDescription = forwardRef(function AlertDescription(
  { className, ...props },
  ref
) {
  return (
    <div
      ref={ref}
      className={cn("text-sm text-muted-foreground [&_p]:leading-relaxed", className)}
      {...props}
    />
  );
});

export { Alert, AlertTitle, AlertDescription };
