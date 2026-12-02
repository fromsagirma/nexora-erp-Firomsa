import { ClipboardList } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatusBadge } from "@/components/shared/StatusBadge";

const PO_STATUS_VARIANTS = {
  DRAFT: "info",
  ORDERED: "pending",
  PARTIALLY_RECEIVED: "warning",
  FULLY_RECEIVED: "success",
  CANCELLED: "destructive",
};

function PurchaseOrderDetailDialog({ order, open, onOpenChange }) {
  if (!order) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>{order.orderNumber || order.id}</span>
          </DialogTitle>
          <DialogDescription>
            Supplier: {order.supplierName || "—"}
          </DialogDescription>
        </DialogHeader>

        <dl className="grid grid-cols-3 gap-4 rounded-md border border-border bg-surface-soft p-3 text-sm">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Status
            </dt>
            <dd className="mt-1">
              <StatusBadge
                variant={PO_STATUS_VARIANTS[order.status] || "neutral"}
                label={order.status?.replaceAll("_", " ")}
              />
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Order Date
            </dt>
            <dd className="mt-1 tabular-nums text-foreground">
              {order.orderDate ? new Date(order.orderDate).toLocaleDateString() : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Total (USD)
            </dt>
            <dd className="mt-1 font-semibold tabular-nums text-foreground">
              ${Number(order.total || 0).toFixed(2)}
            </dd>
          </div>
        </dl>

        <div className="rounded-md border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead className="text-right">Ordered</TableHead>
                <TableHead className="text-right">Received</TableHead>
                <TableHead className="text-right">Remaining</TableHead>
                <TableHead className="text-right">Unit Cost</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(order.items ?? []).map((item) => {
                const ordered = Number(item.quantityOrdered || 0);
                const received = Number(item.quantityReceived || 0);
                const remaining = Math.max(0, ordered - received);
                return (
                  <TableRow key={item.id}>
                    <TableCell>
                      <p className="font-medium text-foreground">{item.productName}</p>
                      <p className="font-mono text-xs text-muted-foreground">{item.productSku}</p>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {ordered.toFixed(3)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">
                      {received.toFixed(3)}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {remaining.toFixed(3)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      ${Number(item.unitCost || 0).toFixed(2)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export { PurchaseOrderDetailDialog };
