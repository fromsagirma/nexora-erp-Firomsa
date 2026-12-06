import { CheckCircle2, FileText, PackageCheck, XCircle } from "lucide-react";
import { Can } from "@/features/auth/components/Can";
import { PERMISSIONS } from "@/lib/permissions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { StatusBadge } from "@/components/shared/StatusBadge";
import {
  formatUsd,
  getSalesOrderStatusProps,
} from "@/features/sales/schemas/sales-order.schema";

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function getReservationVariant(status) {
  if (status === "ACTIVE") return "info";
  if (status === "CONSUMED") return "success";
  if (status === "RELEASED") return "neutral";
  return "neutral";
}

function SalesOrderDetailDialog({
  order,
  open,
  onOpenChange,
  onRequestAction,
  onGenerateInvoice,
  isBusy = false,
}) {
  if (!order) return null;
  const statusProps = getSalesOrderStatusProps(order.status);
  const displayOrderNumber = order.orderNumber || order.id?.slice(0, 8).toUpperCase();
  const displayCustomerName = order.customerName || order.customer?.name || "—";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>{displayOrderNumber}</DialogTitle>
            <StatusBadge status={statusProps.status} label={statusProps.label} />
            {order.isSimulated ? (
              <Badge variant="outline" className="text-[10px]">
                Simulated
              </Badge>
            ) : null}
          </div>
          <DialogDescription>
            Customer: {displayCustomerName} · Ordered {formatDate(order.orderDate)}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-3 rounded-lg border border-border bg-muted/20 p-3 text-sm">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Customer
            </p>
            <p className="mt-1 font-medium text-foreground">{displayCustomerName}</p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Order Date
            </p>
            <p className="mt-1 text-foreground">{formatDate(order.orderDate)}</p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Order Total
            </p>
            <p className="mt-1 font-semibold tabular-nums text-foreground">
              {formatUsd(order.total)}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-3 py-2.5">Product</th>
                <th className="px-3 py-2.5">Warehouse</th>
                <th className="px-3 py-2.5 text-right">Qty</th>
                <th className="px-3 py-2.5 text-right">Unit Price</th>
                <th className="px-3 py-2.5 text-right">Line Total</th>
                <th className="px-3 py-2.5">Reservation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {order.items.map((item) => {
                const lineTotal = Number(item.quantity) * Number(item.unitPrice);
                return (
                  <tr key={item.id}>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-foreground">
                        {item.productName || item.product?.name || "—"}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {item.productSku || item.product?.sku || "—"}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">
                      {item.warehouseCode ? `${item.warehouseCode} — ` : ""}
                      {item.warehouseName || item.warehouse?.name || "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{item.quantity}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {formatUsd(item.unitPrice)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium tabular-nums">
                      {formatUsd(lineTotal)}
                    </td>
                    <td className="px-3 py-2.5">
                      {item.reservation ? (
                        <StatusBadge
                          status={getReservationVariant(item.reservation.status)}
                          label={item.reservation.status}
                        />
                      ) : (
                        <span className="text-xs text-muted-foreground">None</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <DialogFooter className="flex flex-wrap gap-2 sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {order.status === "DRAFT" ? (
              <Button
                type="button"
                disabled={isBusy}
                onClick={() => onRequestAction?.("confirm", order)}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Confirm & Reserve</span>
              </Button>
            ) : null}

            {order.status === "CONFIRMED" ? (
              <Button
                type="button"
                disabled={isBusy}
                onClick={() => onRequestAction?.("fulfill", order)}
              >
                <PackageCheck className="h-4 w-4" aria-hidden="true" />
                <span>Fulfill Order</span>
              </Button>
            ) : null}

            {order.status === "DRAFT" || order.status === "CONFIRMED" ? (
              <Button
                type="button"
                variant="outline"
                disabled={isBusy}
                onClick={() => onRequestAction?.("cancel", order)}
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                <span>Cancel Order</span>
              </Button>
            ) : null}

            {order.status === "FULFILLED" && onGenerateInvoice ? (
              <Can permission={PERMISSIONS.SALES_INVOICES_CREATE}>
                <Button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onGenerateInvoice(order)}
                >
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  <span>Generate Invoice</span>
                </Button>
              </Can>
            ) : null}
          </div>

          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export { SalesOrderDetailDialog };
