import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SalesInvoiceDetailDialog } from "@/features/sales/components/SalesInvoiceDetailDialog";
import { salesApi } from "@/features/sales/sales.api";
import { useAuthStore } from "@/features/auth/auth.store";
import { AUTH_STATUS } from "@/features/auth/auth.constants";
import { PERMISSIONS } from "@/lib/permissions";

function renderWithQuery(ui) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("Phase 3 — InvoicePaymentsPanel in SalesInvoiceDetailDialog", () => {
  const sampleInvoice = {
    id: "inv-pay-1",
    invoiceNumber: "INV-2026-00010",
    salesOrderId: "so-11112222-3333-4444-8888-555566667777",
    customerName: "Acme Corp",
    invoiceDate: "2026-12-01T00:00:00.000Z",
    dueDate: "2027-01-01T00:00:00.000Z",
    currency: "USD",
    subtotal: "300.00",
    total: "300.00",
    amountPaid: "100.00",
    status: "PARTIALLY_PAID",
    items: [],
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.setState({
      status: AUTH_STATUS.AUTHENTICATED,
      user: {
        id: "u-mgr",
        fullName: "Manager User",
        role: "Manager",
        permissions: [
          PERMISSIONS.SALES_INVOICES_VIEW,
          PERMISSIONS.PAYMENTS_CUSTOMER_VIEW,
          PERMISSIONS.PAYMENTS_CUSTOMER_RECORD,
          PERMISSIONS.PAYMENTS_CUSTOMER_REVERSE,
        ],
      },
    });
  });

  it("renders payment history, outstanding balance, and records a payment", async () => {
    vi.spyOn(salesApi, "listCustomerPayments").mockResolvedValue({
      success: true,
      data: {
        invoice: { ...sampleInvoice, outstandingAmount: "200.00", isOverdue: false },
        payments: [
          {
            id: "cpay-1",
            paymentNumber: "CPAY-2026-00001",
            paymentDate: "2026-12-02T00:00:00.000Z",
            method: "CASH",
            reference: "RCPT-1",
            amount: "100.00",
            status: "POSTED",
          },
        ],
      },
    });

    const recordSpy = vi.spyOn(salesApi, "recordCustomerPayment").mockResolvedValue({
      success: true,
      data: {
        payment: { id: "cpay-2", paymentNumber: "CPAY-2026-00002" },
        invoice: { ...sampleInvoice, amountPaid: "300.00", status: "PAID" },
      },
    });

    renderWithQuery(
      <SalesInvoiceDetailDialog
        invoice={sampleInvoice}
        open
        onOpenChange={vi.fn()}
        mode="real"
      />
    );

    expect(await screen.findByText("CPAY-2026-00001")).toBeInTheDocument();
    expect(screen.getByText(/Outstanding:/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Record Payment/i }));
    fireEvent.click(screen.getByRole("button", { name: /Save Payment/i }));

    await waitFor(() => {
      expect(recordSpy).toHaveBeenCalledWith(
        "inv-pay-1",
        expect.objectContaining({
          amount: "200.00",
          method: "BANK_TRANSFER",
        })
      );
    });
  });

  it("hides Record Payment and Reverse buttons for Sales (view-only)", async () => {
    useAuthStore.setState({
      user: {
        id: "u-sales",
        fullName: "Sales User",
        role: "Sales",
        permissions: [
          PERMISSIONS.SALES_INVOICES_VIEW,
          PERMISSIONS.PAYMENTS_CUSTOMER_VIEW,
        ],
      },
    });

    vi.spyOn(salesApi, "listCustomerPayments").mockResolvedValue({
      success: true,
      data: {
        invoice: { ...sampleInvoice, outstandingAmount: "200.00" },
        payments: [
          {
            id: "cpay-1",
            paymentNumber: "CPAY-2026-00001",
            paymentDate: "2026-12-02T00:00:00.000Z",
            method: "CASH",
            amount: "100.00",
            status: "POSTED",
          },
        ],
      },
    });

    renderWithQuery(
      <SalesInvoiceDetailDialog
        invoice={sampleInvoice}
        open
        onOpenChange={vi.fn()}
        mode="real"
      />
    );

    expect(await screen.findByText("CPAY-2026-00001")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Record Payment/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Reverse/i })).not.toBeInTheDocument();
  });
});
