import { useState } from "react";
import { Download, Printer, XCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { InvoicePaymentsPanel } from "@/components/shared/InvoicePaymentsPanel";
import { Can } from "@/features/auth/components/Can";
import { formatUsd } from "@/features/sales/schemas/sales-order.schema";
import { salesApi } from "@/features/sales/sales.api";
import { salesInvoiceKeys } from "@/features/sales/salesInvoices.queries";
import { PERMISSIONS } from "@/lib/permissions";

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function getInvoiceStatusProps(status) {
  if (status === "VOID") return { status: "danger", label: "Void" };
  if (status === "PAID") return { status: "success", label: "Paid" };
  if (status === "PARTIALLY_PAID") return { status: "warning", label: "Partially Paid" };
  return { status: "info", label: "Issued" };
}

export function SalesInvoiceDetailDialog({
  invoice,
  open,
  onOpenChange,
  mode,
  onVoidInvoice,
  onInvoiceUpdated,
  isVoiding = false,
}) {
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(null);
  const [showVoidInput, setShowVoidInput] = useState(false);
  const [voidReason, setVoidReason] = useState("");

  if (!invoice) return null;

  const statusProps = getInvoiceStatusProps(invoice.status);
  const isDemo = mode === "demo" || invoice.isSimulated;

  const handleDownloadPdf = async () => {
    setDownloadError(null);
    setDownloading(true);
    try {
      await salesApi.downloadSalesInvoicePdf(invoice.id, invoice.invoiceNumber);
    } catch (err) {
      setDownloadError(err?.message || "Failed to download invoice PDF.");
    } finally {
      setDownloading(false);
    }
  };

  const handleConfirmVoid = async () => {
    if (!voidReason.trim()) return;
    await onVoidInvoice?.(invoice.id, voidReason.trim());
    setVoidReason("");
    setShowVoidInput(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto print:shadow-none">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>{invoice.invoiceNumber}</DialogTitle>
            <StatusBadge status={statusProps.status} label={statusProps.label} />
            {isDemo ? (
              <Badge variant="outline" className="text-[10px]">
                Simulated
              </Badge>
            ) : null}
          </div>
          <DialogDescription>
            Sales Order: {invoice.salesOrderId?.slice(0, 8).toUpperCase()} · Issued{" "}
            {formatDate(invoice.invoiceDate)}
          </DialogDescription>
        </DialogHeader>

        {downloadError ? (
          <Alert variant="destructive">
            <AlertDescription>{downloadError}</AlertDescription>
          </Alert>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2 rounded-lg border border-border bg-muted/20 p-4 text-sm">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Bill To (Snapshot)
            </p>
            <p className="mt-1 font-semibold text-foreground">{invoice.customerName}</p>
            {invoice.customerEmail ? (
              <p className="text-xs text-muted-foreground">{invoice.customerEmail}</p>
            ) : null}
            {invoice.customerPhone ? (
              <p className="text-xs text-muted-foreground">{invoice.customerPhone}</p>
            ) : null}
            {invoice.customerAddress ? (
              <p className="text-xs text-muted-foreground">{invoice.customerAddress}</p>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Invoice Date
              </p>
              <p className="mt-1 text-foreground">{formatDate(invoice.invoiceDate)}</p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Due Date
              </p>
              <p className="mt-1 text-foreground">{formatDate(invoice.dueDate)}</p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Currency
              </p>
              <p className="mt-1 text-foreground">{invoice.currency || "USD"}</p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Invoice Total
              </p>
              <p className="mt-1 font-semibold tabular-nums text-foreground">
                {formatUsd(invoice.total)}
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-3 py-2.5">Product</th>
                <th className="px-3 py-2.5">Unit</th>
                <th className="px-3 py-2.5 text-right">Qty</th>
                <th className="px-3 py-2.5 text-right">Unit Price</th>
                <th className="px-3 py-2.5 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(invoice.items || []).map((item) => (
                <tr key={item.id}>
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-foreground">{item.productName}</div>
                    <div className="text-xs text-muted-foreground">{item.productSku}</div>
                  </td>
                  <td className="px-3 py-2.5 text-muted-foreground">{item.productUnit}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{item.quantity}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {formatUsd(item.unitPrice)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-medium tabular-nums">
                    {formatUsd(item.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col items-end gap-1 text-sm">
          <div className="flex w-56 justify-between text-muted-foreground">
            <span>Subtotal</span>
            <span className="tabular-nums">{formatUsd(invoice.subtotal)}</span>
          </div>
          <div className="flex w-56 justify-between border-t border-border pt-1.5 font-semibold text-foreground">
            <span>Total</span>
            <span className="tabular-nums">{formatUsd(invoice.total)}</span>
          </div>
        </div>

        {invoice.notes ? (
          <div className="rounded-md border border-border bg-muted/20 p-3 text-xs text-muted-foreground">
            <span className="font-semibold text-foreground">Notes: </span>
            {invoice.notes}
          </div>
        ) : null}

        {invoice.status === "VOID" && invoice.voidReason ? (
          <Alert variant="destructive">
            <AlertDescription>
              <strong>Void Reason:</strong> {invoice.voidReason}
            </AlertDescription>
          </Alert>
        ) : null}

        {!isDemo ? (
          <InvoicePaymentsPanel
            invoice={invoice}
            queryKey={["customer-payments", invoice.id]}
            invalidateKeys={[salesInvoiceKeys.all]}
            fetchPayments={salesApi.listCustomerPayments}
            recordPayment={salesApi.recordCustomerPayment}
            reversePayment={salesApi.reverseCustomerPayment}
            viewPermission={PERMISSIONS.PAYMENTS_CUSTOMER_VIEW}
            recordPermission={PERMISSIONS.PAYMENTS_CUSTOMER_RECORD}
            reversePermission={PERMISSIONS.PAYMENTS_CUSTOMER_REVERSE}
            canAcceptPayments={invoice.status !== "VOID" && invoice.status !== "PAID"}
            onInvoiceUpdated={onInvoiceUpdated}
          />
        ) : null}

        {showVoidInput && invoice.status === "ISSUED" ? (
          <div className="flex flex-col gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3">
            <p className="text-xs font-medium text-destructive">
              Provide a reason to void this invoice (cannot be undone):
            </p>
            <div className="flex gap-2">
              <Input
                placeholder="Reason for voiding invoice"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                disabled={isVoiding}
              />
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={isVoiding || !voidReason.trim()}
                onClick={handleConfirmVoid}
              >
                {isVoiding ? "Voiding..." : "Confirm Void"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isVoiding}
                onClick={() => setShowVoidInput(false)}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : null}

        <DialogFooter className="gap-2 sm:justify-between print:hidden">
          <div className="flex gap-2">
            {invoice.status === "ISSUED" ? (
              <Can permission={PERMISSIONS.SALES_INVOICES_VOID}>
                <Button
                  type="button"
                  variant="outline"
                  className="text-destructive hover:text-destructive"
                  disabled={isVoiding}
                  onClick={() => setShowVoidInput(true)}
                >
                  <XCircle className="mr-1.5 h-4 w-4" />
                  Void Invoice
                </Button>
              </Can>
            ) : null}
          </div>

          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => window.print()}>
              <Printer className="mr-1.5 h-4 w-4" />
              Print
            </Button>
            {!isDemo ? (
              <Button type="button" onClick={handleDownloadPdf} disabled={downloading}>
                <Download className="mr-1.5 h-4 w-4" />
                {downloading ? "Downloading..." : "Download PDF"}
              </Button>
            ) : null}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
