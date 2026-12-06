import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SalesInvoicesPage } from "@/features/sales/pages/SalesInvoicesPage";
import { Sidebar } from "@/layouts/components/Sidebar";
import { salesApi } from "@/features/sales/sales.api";
import { useAuthStore } from "@/features/auth/auth.store";
import { AUTH_STATUS } from "@/features/auth/auth.constants";
import { useUiStore } from "@/store/ui.store";
import { PERMISSIONS } from "@/lib/permissions";

function renderWithProviders(ui) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Phase 1 — SalesInvoicesPage & RBAC", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useUiStore.setState({ workflowMode: "real", sidebarOpen: false });
    useAuthStore.setState({
      status: AUTH_STATUS.AUTHENTICATED,
      user: {
        id: "u-sales",
        fullName: "Sales User",
        role: "Sales",
        permissions: [
          PERMISSIONS.DASHBOARD_VIEW,
          PERMISSIONS.SALES_ORDERS_VIEW,
          PERMISSIONS.SALES_INVOICES_VIEW,
          PERMISSIONS.SALES_INVOICES_CREATE,
        ],
      },
    });
  });

  it("renders invoice list from real API without fake data and triggers PDF download", async () => {
    const sampleInvoice = {
      id: "inv-1",
      invoiceNumber: "INV-2026-00001",
      salesOrderId: "so-11112222-3333-4444-8888-555566667777",
      customerName: "Acme Corp",
      invoiceDate: "2026-12-05T00:00:00.000Z",
      dueDate: "2027-01-04T00:00:00.000Z",
      currency: "USD",
      subtotal: "240.00",
      total: "240.00",
      status: "ISSUED",
      items: [
        {
          id: "item-1",
          productName: "Wireless Scanner",
          productSku: "SCN-001",
          productUnit: "piece",
          quantity: "2",
          unitPrice: "120.00",
          lineTotal: "240.00",
        },
      ],
    };

    vi.spyOn(salesApi, "listSalesInvoices").mockResolvedValue({
      success: true,
      data: { items: [sampleInvoice], total: 1, page: 1, pages: 1, limit: 10 },
    });
    const pdfSpy = vi
      .spyOn(salesApi, "downloadSalesInvoicePdf")
      .mockResolvedValue(undefined);

    renderWithProviders(<SalesInvoicesPage />);

    expect(await screen.findByText("INV-2026-00001")).toBeInTheDocument();
    expect(screen.getByText("Acme Corp")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Generate Invoice/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^PDF$/i }));
    await waitFor(() => {
      expect(pdfSpy).toHaveBeenCalledWith("inv-1", "INV-2026-00001");
    });

    fireEvent.click(screen.getByRole("button", { name: /^View$/i }));
    expect(await screen.findByText("Wireless Scanner")).toBeInTheDocument();
    expect(screen.getByText("SCN-001")).toBeInTheDocument();
  });

  it("renders empty state when Live API returns no invoices", async () => {
    vi.spyOn(salesApi, "listSalesInvoices").mockResolvedValue({
      success: true,
      data: { items: [], total: 0, page: 1, pages: 1, limit: 10 },
    });

    renderWithProviders(<SalesInvoicesPage />);
    expect(await screen.findByText("No sales invoices found")).toBeInTheDocument();
  });

  it("shows Sales Invoices in Sidebar for Sales and hides it for Warehouse", () => {
    const { rerender } = render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole("button", { name: /^Sales$/i }));
    expect(screen.getByText("Sales Invoices")).toBeInTheDocument();

    useAuthStore.setState({
      user: {
        id: "u-wh",
        fullName: "Warehouse User",
        role: "Warehouse",
        permissions: [PERMISSIONS.DASHBOARD_VIEW, PERMISSIONS.INVENTORY_BALANCES_VIEW],
      },
    });

    rerender(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>
    );
    expect(screen.queryByText("Sales Invoices")).not.toBeInTheDocument();
  });
});
