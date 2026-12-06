import { useMemo, useState } from "react";
import { AlertCircle, AlertTriangle, FileCheck2 } from "lucide-react";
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
import { useSuppliers } from "@/features/suppliers/suppliers.queries";
import { usePurchaseOrders } from "@/features/purchasing/purchasing.queries";
import { useRecordSupplierInvoice } from "@/features/purchasing/supplierInvoices.queries";
import { formatUsd } from "@/features/sales/schemas/sales-order.schema";

function todayInputDate() {
  return new Date().toISOString().slice(0, 10);
}

function plusDaysInputDate(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function SupplierInvoiceFormDialog({ open, onOpenChange, mode, onSuccess }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileCheck2 className="h-5 w-5 text-primary" />
            Record Supplier Invoice
          </DialogTitle>
          <DialogDescription>
            Link a supplier bill to an eligible Purchase Order. Nexora performs a 3-way match
            against ordered and received quantities without altering stock balances.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <SupplierInvoiceFormBody mode={mode} onOpenChange={onOpenChange} onSuccess={onSuccess} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function SupplierInvoiceFormBody({ mode, onOpenChange, onSuccess }) {
  const [supplierId, setSupplierId] = useState("");
  const [purchaseOrderId, setPurchaseOrderId] = useState("");
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(todayInputDate);
  const [dueDate, setDueDate] = useState(() => plusDaysInputDate(30));
  const [notes, setNotes] = useState("");
  const [lineEdits, setLineEdits] = useState({});
  const [formError, setFormError] = useState(null);

  const suppliersQuery = useSuppliers(mode, { page: 1, limit: 50, isActive: "true" });
  const ordersQuery = usePurchaseOrders(mode, {
    page: 1,
    limit: 50,
    ...(supplierId ? { supplierId } : {}),
  });
  const recordMutation = useRecordSupplierInvoice(mode);

  const suppliers = suppliersQuery.data?.items ?? [];
  const eligibleOrders = useMemo(() => {
    const all = ordersQuery.data?.items ?? [];
    return all.filter(
      (po) =>
        (!supplierId || po.supplierId === supplierId) &&
        ["ORDERED", "PARTIALLY_RECEIVED", "FULLY_RECEIVED"].includes(po.status)
    );
  }, [ordersQuery.data, supplierId]);

  const selectedPo = useMemo(
    () => eligibleOrders.find((po) => po.id === purchaseOrderId) || null,
    [eligibleOrders, purchaseOrderId]
  );

  const handleSelectSupplier = (nextSupplierId) => {
    setSupplierId(nextSupplierId);
    setPurchaseOrderId("");
    setLineEdits({});
    setFormError(null);
  };

  const handleSelectPo = (nextPoId) => {
    setPurchaseOrderId(nextPoId);
    setFormError(null);
    const po = eligibleOrders.find((p) => p.id === nextPoId);
    if (!po) {
      setLineEdits({});
      return;
    }
    const nextEdits = {};
    for (const item of po.items || []) {
      const received = Number(item.quantityReceived ?? 0);
      const ordered = Number(item.quantityOrdered ?? 0);
      nextEdits[item.id] = {
        include: true,
        quantityInvoiced: String(received > 0 ? received : ordered),
        unitCost: String(item.unitCost ?? "0.00"),
      };
    }
    setLineEdits(nextEdits);
  };

  const updateLine = (poItemId, patch) => {
    setLineEdits((prev) => ({
      ...prev,
      [poItemId]: { ...prev[poItemId], ...patch },
    }));
  };

  const matchPreview = useMemo(() => {
    if (!selectedPo) return { hasDiscrepancy: false, subtotal: 0 };
    let hasDiscrepancy = false;
    let subtotal = 0;

    for (const item of selectedPo.items || []) {
      const edit = lineEdits[item.id];
      if (!edit?.include) continue;
      const qty = Number(edit.quantityInvoiced || 0);
      const cost = Number(edit.unitCost || 0);
      const received = Number(item.quantityReceived ?? 0);
      const poCost = Number(item.unitCost ?? 0);

      if (qty > received || qty > Number(item.quantityOrdered) || cost !== poCost) {
        hasDiscrepancy = true;
      }
      subtotal += qty * cost;
    }
    return { hasDiscrepancy, subtotal };
  }, [selectedPo, lineEdits]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);

    if (!supplierId) return setFormError("Please select a supplier.");
    if (!purchaseOrderId || !selectedPo) return setFormError("Please select a purchase order.");
    if (!supplierInvoiceNumber.trim()) {
      return setFormError("Supplier invoice number is required.");
    }
    if (dueDate < invoiceDate) {
      return setFormError("Due date cannot be earlier than invoice date.");
    }

    const itemsPayload = (selectedPo.items || [])
      .filter((item) => lineEdits[item.id]?.include)
      .map((item) => ({
        purchaseOrderItemId: item.id,
        quantityInvoiced: String(lineEdits[item.id]?.quantityInvoiced || "").trim(),
        unitCost: String(lineEdits[item.id]?.unitCost || "").trim(),
      }));

    if (itemsPayload.length === 0) {
      return setFormError("Include at least one invoice line item.");
    }

    try {
      const created = await recordMutation.mutateAsync({
        supplierId,
        purchaseOrderId,
        supplierInvoiceNumber: supplierInvoiceNumber.trim(),
        invoiceDate: new Date(`${invoiceDate}T00:00:00.000Z`).toISOString(),
        dueDate: new Date(`${dueDate}T23:59:59.000Z`).toISOString(),
        notes: notes.trim() || undefined,
        items: itemsPayload,
      });
      onOpenChange(false);
      onSuccess?.(created);
    } catch (err) {
      setFormError(err?.message || "Failed to record supplier invoice.");
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {formError ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Cannot record supplier invoice</AlertTitle>
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Supplier" required>
          <Select value={supplierId} onValueChange={handleSelectSupplier}>
            <SelectTrigger>
              <SelectValue placeholder="Select supplier" />
            </SelectTrigger>
            <SelectContent>
              {suppliers.map((sup) => (
                <SelectItem key={sup.id} value={sup.id}>
                  {sup.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>

        <FormField label="Purchase Order" required>
          <Select
            value={purchaseOrderId}
            onValueChange={handleSelectPo}
            disabled={!supplierId || ordersQuery.isPending}
          >
            <SelectTrigger>
              <SelectValue
                placeholder={
                  !supplierId
                    ? "Select supplier first"
                    : eligibleOrders.length === 0
                      ? "No eligible POs for supplier"
                      : "Select purchase order"
                }
              />
            </SelectTrigger>
            <SelectContent>
              {eligibleOrders.map((po) => (
                <SelectItem key={po.id} value={po.id}>
                  {po.id.slice(0, 8).toUpperCase()} — {po.status} ({formatUsd(po.total)})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="Supplier Invoice #" required>
          <Input
            placeholder="e.g. SUP-INV-2026-01"
            value={supplierInvoiceNumber}
            onChange={(e) => setSupplierInvoiceNumber(e.target.value)}
            required
          />
        </FormField>
        <FormField label="Invoice Date" required>
          <Input
            type="date"
            value={invoiceDate}
            onChange={(e) => setInvoiceDate(e.target.value)}
            required
          />
        </FormField>
        <FormField label="Due Date" required>
          <Input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            required
          />
        </FormField>
      </div>

      {selectedPo ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-foreground">
              Three-Way Match Line Comparison
            </p>
            <p className="text-sm font-semibold tabular-nums">
              Estimated Total: {formatUsd(matchPreview.subtotal)}
            </p>
          </div>

          {matchPreview.hasDiscrepancy ? (
            <Alert variant="warning">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Discrepancy detected</AlertTitle>
              <AlertDescription>
                Billed quantity exceeds received quantity or unit cost differs from the PO. This
                invoice will be flagged as DISCREPANCY for review.
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Include</th>
                  <th className="px-3 py-2">Product</th>
                  <th className="px-3 py-2 text-right">Ordered</th>
                  <th className="px-3 py-2 text-right">Received</th>
                  <th className="px-3 py-2 text-right">PO Cost</th>
                  <th className="px-3 py-2 text-right">Qty Invoiced</th>
                  <th className="px-3 py-2 text-right">Billed Cost ($)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(selectedPo.items || []).map((item) => {
                  const edit = lineEdits[item.id] || {
                    include: true,
                    quantityInvoiced: "",
                    unitCost: "",
                  };
                  return (
                    <tr key={item.id}>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          checked={Boolean(edit.include)}
                          onChange={(e) =>
                            updateLine(item.id, { include: e.target.checked })
                          }
                        />
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium text-foreground">
                          {item.product?.name || "—"}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {item.product?.sku || "—"}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {item.quantityOrdered}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {item.quantityReceived ?? "0.000"}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatUsd(item.unitCost)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Input
                          className="h-8 w-24 text-right tabular-nums ml-auto"
                          inputMode="decimal"
                          placeholder="0"
                          disabled={!edit.include}
                          value={edit.quantityInvoiced}
                          onChange={(e) =>
                            updateLine(item.id, { quantityInvoiced: e.target.value })
                          }
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Input
                          className="h-8 w-24 text-right tabular-nums ml-auto"
                          inputMode="decimal"
                          placeholder="0.00"
                          disabled={!edit.include}
                          value={edit.unitCost}
                          onChange={(e) =>
                            updateLine(item.id, { unitCost: e.target.value })
                          }
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <FormField label="Notes (Optional)">
        <Input
          placeholder="Optional billing notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={500}
        />
      </FormField>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={() => onOpenChange(false)}
          disabled={recordMutation.isPending}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={recordMutation.isPending || !selectedPo}>
          {recordMutation.isPending ? "Recording..." : "Record Supplier Invoice"}
        </Button>
      </DialogFooter>
    </form>
  );
}
