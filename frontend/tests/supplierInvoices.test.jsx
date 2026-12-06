import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SupplierInvoicesPage } from "@/features/purchasing/pages/SupplierInvoicesPage";
import { Sidebar } from "@/layouts/components/Sidebar";
import { purchasingApi } from "@/features/purchasing/purchasing.api";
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

describe("Phase 2 — SupplierInvoicesPage & RBAC", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useUiStore.setState({ workflowMode: "real", sidebarOpen: false });
    useAuthStore.setState({
      status: AUTH_STATUS.AUTHENTICATED,
      user: {
        id: "u-mgr",
        fullName: "Manager User",
        role: "Manager",
        permissions: [
          PERMISSIONS.DASHBOARD_VIEW,
          PERMISSIONS.PURCHASING_ORDERS_VIEW,
          PERMISSIONS.PURCHASING_INVOICES_VIEW,
          PERMISSIONS.PURCHASING_INVOICES_CREATE,
          PERMISSIONS.PURCHASING_INVOICES_APPROVE,
          PERMISSIONS.PURCHASING_INVOICES_VOID,
        ],
      },
    });
  });

  it("renders supplier invoices with 3-way match discrepancy and detail breakdown", async () => {
    const sample = {
      id: "sinv-1",
      internalNumber: "SINV-2026-00001",
      supplierInvoiceNumber: "SUP-9981",
      supplierName: "Alpha Hardware",
      purchaseOrderId: "po-11112222-3333-4444-8888-555566667777",
      invoiceDate: "2026-12-05T00:00:00.000Z",
      dueDate: "2027-01-04T00:00:00.000Z",
      total: "1000.00",
      status: "DISCREPANCY",
      matchStatus: "QUANTITY_MISMATCH",
      items: [
        {
          id: "item-1",
          productName: "Barcode Terminal",
          productSku: "SINV-001",
          orderedQtySnapshot: "20",
          receivedQtySnapshot: "18",
          previouslyInvoicedSnapshot: "0",
          quantityInvoiced: "20",
          poUnitCostSnapshot: "50.00",
          unitCost: "50.00",
          lineTotal: "1000.00",
          lineMatchStatus: "QUANTITY_MISMATCH",
        },
      ],
    };

    vi.spyOn(purchasingApi, "listSupplierInvoices").mockResolvedValue({
      success: true,
      data: { items: [sample], total: 1, page: 1, pages: 1, limit: 10 },
    });

    renderWithProviders(<SupplierInvoicesPage />);

    expect(await screen.findByText("SINV-2026-00001")).toBeInTheDocument();
    expect(screen.getByText("SUP-9981")).toBeInTheDocument();
    expect(screen.getByText("Discrepancy")).toBeInTheDocument();
    expect(screen.getByText("Qty Mismatch")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^View$/i }));
    expect(await screen.findByText("Three-Way Match Discrepancy")).toBeInTheDocument();
    expect(screen.getByText("Barcode Terminal")).toBeInTheDocument();
  });

  it("renders empty state when Live API returns no supplier invoices", async () => {
    vi.spyOn(purchasingApi, "listSupplierInvoices").mockResolvedValue({
      success: true,
      data: { items: [], total: 0, page: 1, pages: 1, limit: 10 },
    });

    renderWithProviders(<SupplierInvoicesPage />);
    expect(await screen.findByText("No supplier invoices recorded")).toBeInTheDocument();
  });

  it("shows Supplier Invoices in Sidebar for Manager and hides it for Warehouse", () => {
    const { rerender } = render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole("button", { name: /^Purchasing$/i }));
    expect(screen.getByText("Supplier Invoices")).toBeInTheDocument();

    useAuthStore.setState({
      user: {
        id: "u-wh",
        fullName: "Warehouse User",
        role: "Warehouse",
        permissions: [
          PERMISSIONS.DASHBOARD_VIEW,
          PERMISSIONS.PURCHASING_ORDERS_VIEW,
          PERMISSIONS.PURCHASING_RECEIPTS_VIEW,
        ],
      },
    });

    rerender(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>
    );
    expect(screen.queryByText("Supplier Invoices")).not.toBeInTheDocument();
  });
});
