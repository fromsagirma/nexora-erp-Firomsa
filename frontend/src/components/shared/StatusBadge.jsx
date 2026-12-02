import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  MinusCircle,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const STATUS_CONFIG = {
  success: {
    variant: "success",
    icon: CheckCircle2,
    defaultLabel: "Active",
  },
  warning: {
    variant: "warning",
    icon: AlertTriangle,
    defaultLabel: "Warning",
  },
  destructive: {
    variant: "destructive",
    icon: XCircle,
    defaultLabel: "Error",
  },
  pending: {
    variant: "pending",
    icon: Clock,
    defaultLabel: "Pending",
  },
  info: {
    variant: "info",
    icon: Info,
    defaultLabel: "Info",
  },
  neutral: {
    variant: "neutral",
    icon: MinusCircle,
    defaultLabel: "Inactive",
  },
};

const STATUS_ALIASES = {
  active: "success",
  completed: "success",
  fulfilled: "success",
  received: "success",
  approved: "success",
  in_stock: "success",
  low_stock: "warning",
  partial: "warning",
  pending: "pending",
  draft: "info",
  in_transit: "info",
  ordered: "info",
  cancelled: "destructive",
  rejected: "destructive",
  out_of_stock: "destructive",
  failed: "destructive",
  inactive: "neutral",
  archived: "neutral",
};

function StatusBadge({
  status = "neutral",
  variant,
  label,
  showIcon = true,
  className,
}) {
  const normalizedKey = String(status).toLowerCase().replace(/[\s-]+/g, "_");
  const resolvedVariant = variant || STATUS_ALIASES[normalizedKey] || (STATUS_CONFIG[normalizedKey] ? normalizedKey : "neutral");
  const config = STATUS_CONFIG[resolvedVariant] || STATUS_CONFIG.neutral;
  const Icon = config.icon;

  return (
    <Badge variant={config.variant} className={cn("gap-1.5", className)}>
      {showIcon ? <Icon className="h-3 w-3 shrink-0" aria-hidden="true" /> : null}
      <span>{label || status || config.defaultLabel}</span>
    </Badge>
  );
}

export { StatusBadge };
