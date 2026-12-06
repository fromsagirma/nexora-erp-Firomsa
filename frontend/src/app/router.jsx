import { Suspense, lazy } from "react";
import { createBrowserRouter } from "react-router";
import { AppLayout } from "@/layouts/AppLayout";
import { AuthLayout } from "@/layouts/AuthLayout";
import { NotFoundPage } from "@/app/ModulePendingPage";
import { ProtectedRoute } from "@/features/auth/components/ProtectedRoute";
import { RequirePermission } from "@/features/auth/components/RequirePermission";
import { LoadingState } from "@/components/shared/LoadingState";
import { PERMISSIONS } from "@/lib/permissions";

function lazyPage(importer, exportName, permission = null) {
  const Component = lazy(() =>
    importer().then((mod) => ({ default: mod[exportName] }))
  );

  const element = (
    <Suspense fallback={<LoadingState label="Loading page..." />}>
      <Component />
    </Suspense>
  );

  return permission ? (
    <RequirePermission permission={permission}>{element}</RequirePermission>
  ) : (
    element
  );
}

const loginPage = lazyPage(
  () => import("@/features/auth/pages/LoginPage"),
  "LoginPage"
);
const dashboardPage = lazyPage(
  () => import("@/features/dashboard/pages/DashboardPage"),
  "DashboardPage",
  PERMISSIONS.DASHBOARD_VIEW
);
const categoriesPage = lazyPage(
  () => import("@/features/catalogue/pages/CategoriesPage"),
  "CategoriesPage",
  PERMISSIONS.CATALOGUE_VIEW
);
const productsPage = lazyPage(
  () => import("@/features/catalogue/pages/ProductsPage"),
  "ProductsPage",
  PERMISSIONS.CATALOGUE_VIEW
);
const warehousesPage = lazyPage(
  () => import("@/features/warehouses/pages/WarehousesPage"),
  "WarehousesPage",
  PERMISSIONS.WAREHOUSES_VIEW
);
const inventoryBalancesPage = lazyPage(
  () => import("@/features/inventory/pages/InventoryBalancesPage"),
  "InventoryBalancesPage",
  PERMISSIONS.INVENTORY_BALANCES_VIEW
);
const inventoryMovementsPage = lazyPage(
  () => import("@/features/inventory/pages/InventoryMovementsPage"),
  "InventoryMovementsPage",
  PERMISSIONS.INVENTORY_MOVEMENTS_VIEW
);
const inventoryAdjustmentsPage = lazyPage(
  () => import("@/features/inventory/pages/InventoryAdjustmentsPage"),
  "InventoryAdjustmentsPage",
  PERMISSIONS.INVENTORY_ADJUSTMENTS_VIEW
);
const inventoryTransfersPage = lazyPage(
  () => import("@/features/inventory/pages/InventoryTransfersPage"),
  "InventoryTransfersPage",
  PERMISSIONS.INVENTORY_TRANSFERS_CREATE
);
const suppliersPage = lazyPage(
  () => import("@/features/suppliers/pages/SuppliersPage"),
  "SuppliersPage",
  PERMISSIONS.SUPPLIERS_VIEW
);
const purchaseOrdersPage = lazyPage(
  () => import("@/features/purchasing/pages/PurchaseOrdersPage"),
  "PurchaseOrdersPage",
  PERMISSIONS.PURCHASING_ORDERS_VIEW
);
const goodsReceivingPage = lazyPage(
  () => import("@/features/purchasing/pages/GoodsReceivingPage"),
  "GoodsReceivingPage",
  PERMISSIONS.PURCHASING_RECEIPTS_VIEW
);
const supplierInvoicesPage = lazyPage(
  () => import("@/features/purchasing/pages/SupplierInvoicesPage"),
  "SupplierInvoicesPage",
  PERMISSIONS.PURCHASING_INVOICES_VIEW
);
const customersPage = lazyPage(
  () => import("@/features/customers/pages/CustomersPage"),
  "CustomersPage",
  PERMISSIONS.CUSTOMERS_VIEW
);
const salesOrdersPage = lazyPage(
  () => import("@/features/sales/pages/SalesOrdersPage"),
  "SalesOrdersPage",
  PERMISSIONS.SALES_ORDERS_VIEW
);
const salesDeliveriesPage = lazyPage(
  () => import("@/features/sales/pages/SalesDeliveriesPage"),
  "SalesDeliveriesPage",
  PERMISSIONS.SALES_ORDERS_FULFILL
);
const salesInvoicesPage = lazyPage(
  () => import("@/features/sales/pages/SalesInvoicesPage"),
  "SalesInvoicesPage",
  PERMISSIONS.SALES_INVOICES_VIEW
);
const auditLogsPage = lazyPage(
  () => import("@/features/audit/pages/AuditLogsPage"),
  "AuditLogsPage",
  PERMISSIONS.AUDIT_VIEW
);
const usersPage = lazyPage(
  () => import("@/features/users/pages/UsersPage"),
  "UsersPage",
  PERMISSIONS.USERS_VIEW
);

export const router = createBrowserRouter([
  {
    path: "/login",
    element: <AuthLayout />,
    children: [
      {
        index: true,
        element: loginPage,
      },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        path: "/",
        element: <AppLayout />,
        children: [
          {
            index: true,
            element: dashboardPage,
          },
          {
            path: "catalogue/categories",
            element: categoriesPage,
          },
          {
            path: "catalogue/products",
            element: productsPage,
          },
          {
            path: "warehouses",
            element: warehousesPage,
          },
          {
            path: "inventory/balances",
            element: inventoryBalancesPage,
          },
          {
            path: "inventory/movements",
            element: inventoryMovementsPage,
          },
          {
            path: "inventory/adjustments",
            element: inventoryAdjustmentsPage,
          },
          {
            path: "inventory/transfers",
            element: inventoryTransfersPage,
          },
          {
            path: "suppliers",
            element: suppliersPage,
          },
          {
            path: "purchasing/orders",
            element: purchaseOrdersPage,
          },
          {
            path: "purchasing/receiving",
            element: goodsReceivingPage,
          },
          {
            path: "purchasing/invoices",
            element: supplierInvoicesPage,
          },
          {
            path: "customers",
            element: customersPage,
          },
          {
            path: "sales/orders",
            element: salesOrdersPage,
          },
          {
            path: "sales/deliveries",
            element: salesDeliveriesPage,
          },
          {
            path: "sales/invoices",
            element: salesInvoicesPage,
          },
          {
            path: "audit-logs",
            element: auditLogsPage,
          },
          {
            path: "users",
            element: usersPage,
          },
          {
            path: "*",
            element: <NotFoundPage />,
          },
        ],
      },
    ],
  },
]);
