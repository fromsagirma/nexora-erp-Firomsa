import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Can } from "@/features/auth/components/Can";
import { ProtectedRoute } from "@/features/auth/components/ProtectedRoute";
import { RequirePermission } from "@/features/auth/components/RequirePermission";
import { LoginForm } from "@/features/auth/components/LoginForm";
import { PasswordInput } from "@/features/auth/components/PasswordInput";
import { LoginPage } from "@/features/auth/pages/LoginPage";
import { PurchaseOrderFormDialog } from "@/features/purchasing/components/PurchaseOrderFormDialog";
import { Sidebar } from "@/layouts/components/Sidebar";
import { useAuthStore } from "@/features/auth/auth.store";
import { AUTH_STATUS } from "@/features/auth/auth.constants";
import { PERMISSIONS } from "@/lib/permissions";

describe("StatusBadge", () => {
  it("renders the provided status label", () => {
    render(<StatusBadge variant="success" label="APPROVED" />);
    expect(screen.getByText("APPROVED")).toBeInTheDocument();
  });
});

describe("LoginForm", () => {
  it("shows validation messages when submitted empty", async () => {
    render(
      <MemoryRouter>
        <LoginForm />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    expect(await screen.findByText(/Email address is required/i)).toBeInTheDocument();
    expect(await screen.findByText(/Password is required/i)).toBeInTheDocument();
  });
});

describe("Sidebar RBAC visibility", () => {
  it("shows Users and Audit Logs for Admin and hides restricted items for Sales", () => {
    act(() => {
      useAuthStore.setState({
        user: {
          id: "u1",
          fullName: "Admin User",
          email: "a@nexora.local",
          role: "Admin",
          permissions: Object.values(PERMISSIONS),
        },
        accessToken: "tok",
        status: AUTH_STATUS.AUTHENTICATED,
      });
    });

    const { rerender } = render(
      <MemoryRouter>
        <Sidebar onNavigate={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.getByText("Audit Logs")).toBeInTheDocument();
    expect(screen.getByText("Users")).toBeInTheDocument();
    expect(screen.getByText("Purchasing")).toBeInTheDocument();

    act(() => {
      useAuthStore.setState({
        user: {
          id: "u2",
          fullName: "Sales User",
          email: "s@nexora.local",
          role: "Sales",
          permissions: [
            PERMISSIONS.DASHBOARD_VIEW,
            PERMISSIONS.CATALOGUE_VIEW,
            PERMISSIONS.WAREHOUSES_VIEW,
            PERMISSIONS.INVENTORY_BALANCES_VIEW,
            PERMISSIONS.CUSTOMERS_VIEW,
            PERMISSIONS.SALES_ORDERS_VIEW,
            PERMISSIONS.SALES_ORDERS_FULFILL,
          ],
        },
        accessToken: "tok",
        status: AUTH_STATUS.AUTHENTICATED,
      });
    });

    rerender(
      <MemoryRouter>
        <Sidebar onNavigate={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.queryByText("Audit Logs")).not.toBeInTheDocument();
    expect(screen.queryByText("Users")).not.toBeInTheDocument();
    expect(screen.queryByText("Purchasing")).not.toBeInTheDocument();
    expect(screen.queryByText("Suppliers")).not.toBeInTheDocument();
    expect(screen.getByText("Inventory")).toBeInTheDocument();
    expect(screen.getByText("Sales")).toBeInTheDocument();
    expect(screen.getByText("Customers")).toBeInTheDocument();
  });
});

describe("Can and RequirePermission", () => {
  it("fails closed when permission is missing and renders when granted", () => {
    act(() => {
      useAuthStore.setState({
        user: {
          id: "u2",
          fullName: "Sales User",
          email: "s@nexora.local",
          role: "Sales",
          permissions: [PERMISSIONS.CUSTOMERS_VIEW, PERMISSIONS.REPORTS_SALES_EXPORT],
        },
        accessToken: "tok",
        status: AUTH_STATUS.AUTHENTICATED,
      });
    });

    render(
      <MemoryRouter>
        <Can permission={PERMISSIONS.REPORTS_SALES_EXPORT}>
          <button type="button">Export Sales CSV</button>
        </Can>
        <Can permission={PERMISSIONS.REPORTS_STOCK_EXPORT}>
          <button type="button">Export Stock CSV</button>
        </Can>
        <RequirePermission permission={PERMISSIONS.PURCHASING_ORDERS_VIEW}>
          <div>Restricted Purchasing Page</div>
        </RequirePermission>
      </MemoryRouter>
    );

    expect(screen.getByText("Export Sales CSV")).toBeInTheDocument();
    expect(screen.queryByText("Export Stock CSV")).not.toBeInTheDocument();
    expect(screen.queryByText("Restricted Purchasing Page")).not.toBeInTheDocument();
    expect(screen.getByText("Access denied")).toBeInTheDocument();
  });

  it("denies access while session is initializing and when permissions array is missing", () => {
    act(() => {
      useAuthStore.setState({
        user: { id: "u3", fullName: "No Perms", email: "n@nexora.local", role: "Admin" },
        accessToken: "tok",
        status: AUTH_STATUS.INITIALIZING,
        isInitializing: true,
      });
    });

    render(
      <MemoryRouter>
        <ProtectedRoute />
        <Can permission={PERMISSIONS.USERS_VIEW}>
          <button type="button">Manage Users</button>
        </Can>
      </MemoryRouter>
    );

    expect(screen.getByText("Verifying session...")).toBeInTheDocument();
    expect(screen.queryByText("Manage Users")).not.toBeInTheDocument();
  });
});

describe("Manager and Warehouse Sidebar RBAC", () => {
  it("shows Audit Logs but hides Users for Manager, and hides both for Warehouse", () => {
    act(() => {
      useAuthStore.setState({
        user: {
          id: "m1",
          fullName: "Manager User",
          email: "m@nexora.local",
          role: "Manager",
          permissions: [
            PERMISSIONS.DASHBOARD_VIEW,
            PERMISSIONS.CATALOGUE_VIEW,
            PERMISSIONS.WAREHOUSES_VIEW,
            PERMISSIONS.INVENTORY_BALANCES_VIEW,
            PERMISSIONS.INVENTORY_MOVEMENTS_VIEW,
            PERMISSIONS.SUPPLIERS_VIEW,
            PERMISSIONS.PURCHASING_ORDERS_VIEW,
            PERMISSIONS.CUSTOMERS_VIEW,
            PERMISSIONS.SALES_ORDERS_VIEW,
            PERMISSIONS.AUDIT_VIEW,
          ],
        },
        accessToken: "tok",
        status: AUTH_STATUS.AUTHENTICATED,
        isInitializing: false,
      });
    });

    const { rerender } = render(
      <MemoryRouter>
        <Sidebar onNavigate={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.getByText("Audit Logs")).toBeInTheDocument();
    expect(screen.queryByText("Users")).not.toBeInTheDocument();
    expect(screen.getByText("Purchasing")).toBeInTheDocument();

    act(() => {
      useAuthStore.setState({
        user: {
          id: "w1",
          fullName: "Warehouse User",
          email: "w@nexora.local",
          role: "Warehouse",
          permissions: [
            PERMISSIONS.DASHBOARD_VIEW,
            PERMISSIONS.CATALOGUE_VIEW,
            PERMISSIONS.WAREHOUSES_VIEW,
            PERMISSIONS.INVENTORY_BALANCES_VIEW,
            PERMISSIONS.INVENTORY_MOVEMENTS_VIEW,
            PERMISSIONS.INVENTORY_ADJUSTMENTS_VIEW,
            PERMISSIONS.INVENTORY_ADJUSTMENTS_CREATE,
            PERMISSIONS.INVENTORY_TRANSFERS_CREATE,
            PERMISSIONS.SUPPLIERS_VIEW,
            PERMISSIONS.PURCHASING_ORDERS_VIEW,
            PERMISSIONS.PURCHASING_RECEIPTS_VIEW,
            PERMISSIONS.CUSTOMERS_VIEW,
            PERMISSIONS.SALES_ORDERS_VIEW,
            PERMISSIONS.SALES_ORDERS_FULFILL,
          ],
        },
        accessToken: "tok",
        status: AUTH_STATUS.AUTHENTICATED,
        isInitializing: false,
      });
    });

    rerender(
      <MemoryRouter>
        <Sidebar onNavigate={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.queryByText("Audit Logs")).not.toBeInTheDocument();
    expect(screen.queryByText("Users")).not.toBeInTheDocument();
    expect(screen.getByText("Inventory")).toBeInTheDocument();
    expect(screen.getByText("Purchasing")).toBeInTheDocument();
    expect(screen.getByText("Sales")).toBeInTheDocument();
  });
});

describe("LoginPage and PasswordInput", () => {
  it("renders split-screen branding, workflow pillars, and sign-in form", () => {
    act(() => {
      useAuthStore.setState({
        user: null,
        accessToken: null,
        status: AUTH_STATUS.UNAUTHENTICATED,
        isInitializing: false,
      });
    });

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

    expect(
      screen.getByRole("heading", { name: /Your Operations\./i })
    ).toBeInTheDocument();
    expect(screen.getByText("Sign in to your account")).toBeInTheDocument();
    expect(screen.getByText("Purchasing")).toBeInTheDocument();
    expect(screen.getByText("Inventory")).toBeInTheDocument();
    expect(screen.getByText("Sales")).toBeInTheDocument();
    expect(screen.getByText(/Authorized personnel only/i)).toBeInTheDocument();
  });

  it("toggles password visibility on click", () => {
    render(<PasswordInput placeholder="Secret" />);
    const input = screen.getByPlaceholderText("Secret");
    const toggle = screen.getByRole("button", { name: /show password/i });

    expect(input).toHaveAttribute("type", "password");
    fireEvent.click(toggle);
    expect(input).toHaveAttribute("type", "text");
  });
});

describe("PurchaseOrderFormDialog unitCost UX", () => {
  it("starts Unit Cost (USD) empty with placeholder 0.00 and accepts typing/clearing", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <PurchaseOrderFormDialog
          open
          onOpenChange={vi.fn()}
          mode="demo"
          onSuccess={vi.fn()}
        />
      </QueryClientProvider>
    );

    const unitCostInput = screen.getByPlaceholderText("0.00");
    expect(unitCostInput).toHaveValue("");
    fireEvent.change(unitCostInput, { target: { value: "95.00" } });
    expect(unitCostInput).toHaveValue("95.00");
    fireEvent.change(unitCostInput, { target: { value: "" } });
    expect(unitCostInput).toHaveValue("");
  });
});
