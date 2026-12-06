import { useState } from "react";
import { AlertCircle, FileText } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FormField } from "@/components/shared/FormField";
import { formatUsd } from "@/features/sales/schemas/sales-order.schema";
import { useSalesOrders } from "@/features/sales/sales.queries";
import { useCreateSalesInvoice } from "@/features/sales/salesInvoices.queries";

function todayInputDate() {
  return new Date().toISOString().slice(0, 10);
}

function plusDaysInputDate(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function GenerateInvoiceDialog({
  open,
  onOpenChange,
  mode,
  preselectedOrder = null,
  onSuccess,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            Generate Customer Invoice
          </DialogTitle>
          <DialogDescription>
            Issue an immutable sales invoice from a fulfilled sales order. Totals and line items are
            computed from the fulfilled order on the backend.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <GenerateInvoiceForm
            key={preselectedOrder?.id ?? "new"}
            onOpenChange={onOpenChange}
            mode={mode}
            preselectedOrder={preselectedOrder}
            onSuccess={onSuccess}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function GenerateInvoiceForm({ onOpenChange, mode, preselectedOrder, onSuccess }) {
  const [selectedOrderId, setSelectedOrderId] = useState(preselectedOrder?.id ?? "");
  const [invoiceDate, setInvoiceDate] = useState(todayInputDate);
  const [dueDate, setDueDate] = useState(() => plusDaysInputDate(30));
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState(null);

  const fulfilledOrdersQuery = useSalesOrders(mode, {
    page: 1,
    limit: 50,
    status: "FULFILLED",
    sort: "orderDate DESC",
  });

  const createMutation = useCreateSalesInvoice(mode);

  const fulfilledOrders = fulfilledOrdersQuery.data?.items ?? [];
  const activeOrder =
    preselectedOrder || fulfilledOrders.find((o) => o.id === selectedOrderId) || null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);

    if (!selectedOrderId) {
      setFormError("Please select a fulfilled sales order.");
      return;
    }
    if (activeOrder && activeOrder.status !== "FULFILLED") {
      setFormError(
        `Only FULFILLED sales orders can be invoiced (current status: ${activeOrder.status}).`
      );
      return;
    }
    if (dueDate < invoiceDate) {
      setFormError("Due date cannot be earlier than invoice date.");
      return;
    }

    try {
      const created = await createMutation.mutateAsync({
        salesOrderId: selectedOrderId,
        invoiceDate: new Date(`${invoiceDate}T00:00:00.000Z`).toISOString(),
        dueDate: new Date(`${dueDate}T23:59:59.000Z`).toISOString(),
        notes,
        order: activeOrder,
      });
      onOpenChange(false);
      onSuccess?.(created);
    } catch (err) {
      setFormError(err?.message || "Failed to generate invoice.");
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
          {formError ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Cannot generate invoice</AlertTitle>
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          ) : null}

          <FormField label="Fulfilled Sales Order" required>
            {preselectedOrder ? (
              <div className="rounded-md border border-border bg-muted/30 px-3 py-2 text-sm">
                <span className="font-medium">
                  {preselectedOrder.orderNumber || preselectedOrder.id.slice(0, 8).toUpperCase()}
                </span>{" "}
                · {preselectedOrder.customerName || preselectedOrder.customer?.name} ·{" "}
                <span className="font-semibold tabular-nums">
                  {formatUsd(preselectedOrder.total)}
                </span>
              </div>
            ) : (
              <Select
                value={selectedOrderId}
                onValueChange={setSelectedOrderId}
                disabled={createMutation.isPending || fulfilledOrdersQuery.isPending}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={
                      fulfilledOrdersQuery.isPending
                        ? "Loading fulfilled orders..."
                        : fulfilledOrders.length === 0
                          ? "No fulfilled sales orders available"
                          : "Select a fulfilled sales order"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {fulfilledOrders.map((order) => {
                    const ref = order.orderNumber || order.id.slice(0, 8).toUpperCase();
                    const cust = order.customerName || order.customer?.name || "Customer";
                    return (
                      <SelectItem key={order.id} value={order.id}>
                        {ref} — {cust} ({formatUsd(order.total)})
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            )}
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Invoice Date" required>
              <Input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                disabled={createMutation.isPending}
                required
              />
            </FormField>

            <FormField label="Due Date" required>
              <Input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                disabled={createMutation.isPending}
                required
              />
            </FormField>
          </div>

          <FormField label="Notes (Optional)">
            <Input
              placeholder="e.g. Net 30 payment terms"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={500}
              disabled={createMutation.isPending}
            />
          </FormField>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={createMutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending || !selectedOrderId}>
              {createMutation.isPending ? "Generating..." : "Issue Invoice"}
            </Button>
          </DialogFooter>
        </form>
  );
}
