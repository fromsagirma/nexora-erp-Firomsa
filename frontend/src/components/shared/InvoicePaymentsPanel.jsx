import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CreditCard, RotateCcw } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FormField } from "@/components/shared/FormField";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Can } from "@/features/auth/components/Can";
import { formatUsd } from "@/features/sales/schemas/sales-order.schema";

const PAYMENT_METHODS = [
  { value: "CASH", label: "Cash" },
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "CHEQUE", label: "Cheque" },
  { value: "MOBILE_MONEY", label: "Mobile Money" },
  { value: "CARD", label: "Card" },
  { value: "OTHER", label: "Other" },
];

function todayDateInput() {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function InvoicePaymentsPanel({
  invoice,
  queryKey,
  invalidateKeys = [],
  fetchPayments,
  recordPayment,
  reversePayment,
  viewPermission,
  recordPermission,
  reversePermission,
  canAcceptPayments = true,
  blockedReason = null,
  onInvoiceUpdated,
}) {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(todayDateInput);
  const [method, setMethod] = useState("BANK_TRANSFER");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState(null);
  const [reversingId, setReversingId] = useState(null);
  const [reversalReason, setReversalReason] = useState("");

  const paymentsQuery = useQuery({
    queryKey,
    queryFn: async () => {
      const res = await fetchPayments(invoice.id);
      return res.data;
    },
    enabled: Boolean(invoice?.id),
  });

  const recordMutation = useMutation({
    mutationFn: (payload) => recordPayment(invoice.id, payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey });
      for (const k of invalidateKeys) {
        queryClient.invalidateQueries({ queryKey: k });
      }
      setShowForm(false);
      setAmount("");
      setReference("");
      setNotes("");
      setFormError(null);
      if (res?.data?.invoice) {
        onInvoiceUpdated?.(res.data.invoice);
      }
    },
  });

  const reverseMutation = useMutation({
    mutationFn: ({ paymentId, reason }) => reversePayment(paymentId, { reason }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey });
      for (const k of invalidateKeys) {
        queryClient.invalidateQueries({ queryKey: k });
      }
      setReversingId(null);
      setReversalReason("");
      setFormError(null);
      if (res?.data?.invoice) {
        onInvoiceUpdated?.(res.data.invoice);
      }
    },
  });

  const liveInv = paymentsQuery.data?.invoice || invoice;
  const total = Number(liveInv?.total ?? 0);
  const amountPaid = Number(liveInv?.amountPaid ?? 0);
  const outstanding = Math.max(0, total - amountPaid);
  const payments = paymentsQuery.data?.payments ?? [];

  const handleOpenForm = () => {
    setAmount(outstanding.toFixed(2));
    setPaymentDate(todayDateInput());
    setMethod("BANK_TRANSFER");
    setReference("");
    setNotes("");
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      return setFormError("Payment amount must be greater than zero.");
    }
    if (num > outstanding + 0.0001) {
      return setFormError(
        `Payment amount cannot exceed outstanding balance (${formatUsd(outstanding)}).`
      );
    }

    try {
      await recordMutation.mutateAsync({
        amount: amount.trim(),
        paymentDate: new Date(`${paymentDate}T12:00:00.000Z`).toISOString(),
        method,
        ...(reference.trim() ? { reference: reference.trim() } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
    } catch (err) {
      setFormError(err?.message || "Failed to record payment.");
    }
  };

  const handleReverse = async (paymentId) => {
    setFormError(null);
    if (!reversalReason.trim()) {
      return setFormError("Reversal reason is required.");
    }
    try {
      await reverseMutation.mutateAsync({ paymentId, reason: reversalReason.trim() });
    } catch (err) {
      setFormError(err?.message || "Failed to reverse payment.");
    }
  };

  return (
    <Can permission={viewPermission}>
      <div className="space-y-3 rounded-lg border border-border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-foreground">
              Payments &amp; Settlement
            </h4>
            <p className="text-xs text-muted-foreground">
              Total: <strong>{formatUsd(total)}</strong> · Paid:{" "}
              <strong>{formatUsd(amountPaid)}</strong> · Outstanding:{" "}
              <strong>{formatUsd(outstanding)}</strong>
            </p>
          </div>

          {outstanding > 0 && canAcceptPayments ? (
            <Can permission={recordPermission}>
              <Button
                type="button"
                size="sm"
                onClick={handleOpenForm}
                disabled={showForm || recordMutation.isPending}
              >
                <CreditCard className="mr-1.5 h-3.5 w-3.5" />
                Record Payment
              </Button>
            </Can>
          ) : null}
        </div>

        {blockedReason && outstanding > 0 ? (
          <p className="text-xs text-muted-foreground">{blockedReason}</p>
        ) : null}

        {formError ? (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        ) : null}

        {showForm ? (
          <form
            onSubmit={handleSubmit}
            className="space-y-3 rounded-md border border-border bg-muted/20 p-3"
          >
            <div className="grid gap-3 sm:grid-cols-4">
              <FormField label="Amount ($)" required>
                <Input
                  inputMode="decimal"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  disabled={recordMutation.isPending}
                  required
                />
              </FormField>
              <FormField label="Payment Date" required>
                <Input
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  disabled={recordMutation.isPending}
                  required
                />
              </FormField>
              <FormField label="Method" required>
                <Select
                  value={method}
                  onValueChange={setMethod}
                  disabled={recordMutation.isPending}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_METHODS.map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="Reference (Optional)">
                <Input
                  placeholder="e.g. WIRE-1042"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  disabled={recordMutation.isPending}
                />
              </FormField>
            </div>
            <FormField label="Notes (Optional)">
              <Input
                placeholder="Optional payment note"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                disabled={recordMutation.isPending}
              />
            </FormField>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowForm(false)}
                disabled={recordMutation.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={recordMutation.isPending}>
                {recordMutation.isPending ? "Saving..." : "Save Payment"}
              </Button>
            </div>
          </form>
        ) : null}

        {paymentsQuery.isPending ? (
          <p className="text-xs text-muted-foreground">Loading payment history...</p>
        ) : payments.length === 0 ? (
          <p className="text-xs text-muted-foreground">No payments recorded yet.</p>
        ) : (
          <div className="overflow-x-auto rounded border border-border">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/40 uppercase text-muted-foreground">
                <tr>
                  <th className="px-2.5 py-2">Payment #</th>
                  <th className="px-2.5 py-2">Date</th>
                  <th className="px-2.5 py-2">Method</th>
                  <th className="px-2.5 py-2">Reference</th>
                  <th className="px-2.5 py-2 text-right">Amount</th>
                  <th className="px-2.5 py-2">Status</th>
                  <th className="px-2.5 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-2.5 py-2 font-medium">{p.paymentNumber}</td>
                    <td className="px-2.5 py-2 text-muted-foreground">
                      {formatDate(p.paymentDate)}
                    </td>
                    <td className="px-2.5 py-2">{p.method}</td>
                    <td className="px-2.5 py-2 font-mono">{p.reference || "—"}</td>
                    <td className="px-2.5 py-2 text-right font-medium tabular-nums">
                      {formatUsd(p.amount)}
                    </td>
                    <td className="px-2.5 py-2">
                      <StatusBadge
                        status={p.status === "REVERSED" ? "danger" : "success"}
                        label={p.status}
                      />
                    </td>
                    <td className="px-2.5 py-2 text-right">
                      {p.status === "POSTED" ? (
                        <Can permission={reversePermission}>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={reverseMutation.isPending}
                            onClick={() => {
                              setReversingId(p.id);
                              setReversalReason("");
                            }}
                          >
                            <RotateCcw className="mr-1 h-3 w-3" />
                            Reverse
                          </Button>
                        </Can>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {reversingId ? (
          <div className="flex gap-2 rounded border border-destructive/40 bg-destructive/5 p-2.5">
            <Input
              placeholder="Reason for reversing payment"
              value={reversalReason}
              onChange={(e) => setReversalReason(e.target.value)}
              disabled={reverseMutation.isPending}
            />
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={reverseMutation.isPending || !reversalReason.trim()}
              onClick={() => handleReverse(reversingId)}
            >
              Confirm Reverse
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={reverseMutation.isPending}
              onClick={() => setReversingId(null)}
            >
              Cancel
            </Button>
          </div>
        ) : null}
      </div>
    </Can>
  );
}
