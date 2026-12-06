import { useState } from "react";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { InvoicePaymentsPanel } from "@/components/shared/InvoicePaymentsPanel";
import { Can } from "@/features/auth/components/Can";
import { purchasingApi } from "@/features/purchasing/purchasing.api";
import { supplierInvoiceKeys } from "@/features/purchasing/supplierInvoices.queries";
import { formatUsd } from "@/features/sales/schemas/sales-order.schema";
import { PERMISSIONS } from "@/lib/permissions";

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function getSupplierInvoiceStatusBadge(status) {
  if (status === "MATCHED" || status === "APPROVED" || status === "PAID") {
    return { status: "success", label: status };
  }
  if (status === "DISCREPANCY" || status === "PARTIALLY_PAID") {
    return { status: "warning", label: status === "PARTIALLY_PAID" ? "Partially Paid" : "Discrepancy" };
  }
  if (status === "DISPUTED" || status === "VOID") return { status: "danger", label: status };
  return { status: "neutral", label: status };
}

export function getMatchBadge(matchStatus) {
  if (matchStatus === "MATCHED") return { status: "success", label: "Matched" };
  if (matchStatus === "QUANTITY_MISMATCH") return { status: "warning", label: "Qty Mismatch" };
  if (matchStatus === "PRICE_MISMATCH") return { status: "warning", label: "Price Mismatch" };
  return { status: "danger", label: "Qty & Price Mismatch" };
}

export function SupplierInvoiceDetailDialog({
  invoice,
  open,
  onOpenChange,
  onReview,
  onVoid,
  isBusy = false,
}) {
  const [reviewNotes, setReviewNotes] = useState("");
  const [showVoid, setShowVoid] = useState(false);
  const [voidReason, setVoidReason] = useState("");

  if (!invoice) return null;

  const statusBadge = getSupplierInvoiceStatusBadge(invoice.status);
  const matchBadge = getMatchBadge(invoice.matchStatus);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>{invoice.internalNumber}</DialogTitle>
            <StatusBadge status={statusBadge.status} label={statusBadge.label} />
            <StatusBadge status={matchBadge.status} label={matchBadge.label} />
          </div>
          <DialogDescription>
            Supplier Bill: {invoice.supplierInvoiceNumber} · Supplier: {invoice.supplierName} · PO:{" "}
            {invoice.purchaseOrderId?.slice(0, 8).toUpperCase()}
          </DialogDescription>
        </DialogHeader>

        {invoice.matchStatus !== "MATCHED" ? (
          <Alert variant="warning">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Three-Way Match Discrepancy</AlertTitle>
            <AlertDescription>
              One or more invoice lines differ from Purchase Order cost or Goods Receipt received
              quantities.
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-4 rounded-lg border border-border bg-muted/20 p-3 text-sm">
          <div>
            <p className="text-xs uppercase text-muted-foreground">Supplier</p>
            <p className="mt-1 font-medium">{invoice.supplierName}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-muted-foreground">Invoice Date</p>
            <p className="mt-1">{formatDate(invoice.invoiceDate)}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-muted-foreground">Due Date</p>
            <p className="mt-1">{formatDate(invoice.dueDate)}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-muted-foreground">Total</p>
            <p className="mt-1 font-semibold tabular-nums">{formatUsd(invoice.total)}</p>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Product</th>
                <th className="px-3 py-2 text-right">Ordered</th>
                <th className="px-3 py-2 text-right">Received</th>
                <th className="px-3 py-2 text-right">Prev. Inv</th>
                <th className="px-3 py-2 text-right">Invoiced</th>
                <th className="px-3 py-2 text-right">PO Cost</th>
                <th className="px-3 py-2 text-right">Billed Cost</th>
                <th className="px-3 py-2 text-right">Line Total</th>
                <th className="px-3 py-2">Match</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(invoice.items || []).map((item) => {
                const lm = getMatchBadge(item.lineMatchStatus);
                return (
                  <tr key={item.id}>
                    <td className="px-3 py-2">
                      <div className="font-medium">{item.productName}</div>
                      <div className="text-xs text-muted-foreground">{item.productSku}</div>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {item.orderedQtySnapshot}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {item.receivedQtySnapshot}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {item.previouslyInvoicedSnapshot}
                    </td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums">
                      {item.quantityInvoiced}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatUsd(item.poUnitCostSnapshot)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatUsd(item.unitCost)}
                    </td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums">
                      {formatUsd(item.lineTotal)}
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge status={lm.status} label={lm.label} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {invoice.reviewNotes ? (
          <div className="rounded-md border border-border bg-muted/20 p-3 text-xs">
            <strong>Review Notes:</strong> {invoice.reviewNotes}
          </div>
        ) : null}

        {invoice.status === "VOID" && invoice.voidReason ? (
          <Alert variant="destructive">
            <AlertDescription>
              <strong>Void Reason:</strong> {invoice.voidReason}
            </AlertDescription>
          </Alert>
        ) : null}

        {!invoice.isSimulated ? (
          <InvoicePaymentsPanel
            invoice={invoice}
            queryKey={["supplier-payments", invoice.id]}
            invalidateKeys={[supplierInvoiceKeys.all]}
            fetchPayments={purchasingApi.listSupplierPayments}
            recordPayment={purchasingApi.recordSupplierPayment}
            reversePayment={purchasingApi.reverseSupplierPayment}
            viewPermission={PERMISSIONS.PAYMENTS_SUPPLIER_VIEW}
            recordPermission={PERMISSIONS.PAYMENTS_SUPPLIER_RECORD}
            reversePermission={PERMISSIONS.PAYMENTS_SUPPLIER_REVERSE}
            canAcceptPayments={["MATCHED", "APPROVED", "PARTIALLY_PAID"].includes(invoice.status)}
            blockedReason={
              invoice.status === "DISCREPANCY"
                ? "Approve this discrepancy invoice before recording payment."
                : invoice.status === "DISPUTED"
                  ? "Disputed invoices cannot be paid."
                  : null
            }
          />
        ) : null}

        {invoice.status !== "VOID" ? (
          <Can permission={PERMISSIONS.PURCHASING_INVOICES_APPROVE}>
            <div className="flex flex-col gap-2 rounded-md border border-border bg-muted/10 p-3">
              <p className="text-xs font-medium text-muted-foreground">
                Manager / Admin Review Decision
              </p>
              <div className="flex flex-wrap gap-2">
                <Input
                  className="flex-1 min-w-[200px]"
                  placeholder="Optional review notes"
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  disabled={isBusy}
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => onReview?.(invoice.id, "APPROVED", reviewNotes)}
                >
                  <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                  Approve
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isBusy}
                  onClick={() => onReview?.(invoice.id, "DISPUTED", reviewNotes)}
                >
                  <AlertTriangle className="mr-1 h-3.5 w-3.5" />
                  Dispute
                </Button>
              </div>
            </div>
          </Can>
        ) : null}

        {showVoid && invoice.status !== "VOID" ? (
          <div className="flex gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3">
            <Input
              placeholder="Reason for voiding supplier invoice"
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              disabled={isBusy}
            />
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isBusy || !voidReason.trim()}
              onClick={async () => {
                await onVoid?.(invoice.id, voidReason.trim());
                setVoidReason("");
                setShowVoid(false);
              }}
            >
              Confirm Void
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={() => setShowVoid(false)}
            >
              Cancel
            </Button>
          </div>
        ) : null}

        <DialogFooter className="sm:justify-between">
          <div>
            {invoice.status !== "VOID" ? (
              <Can permission={PERMISSIONS.PURCHASING_INVOICES_VOID}>
                <Button
                  type="button"
                  variant="outline"
                  className="text-destructive hover:text-destructive"
                  disabled={isBusy}
                  onClick={() => setShowVoid(true)}
                >
                  <XCircle className="mr-1.5 h-4 w-4" />
                  Void Invoice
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
