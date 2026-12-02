import { createBrowserRouter } from "react-router";
import { AppLayout } from "@/layouts/AppLayout";
import { AuthLayout } from "@/layouts/AuthLayout";
import { NotFoundPage } from "@/app/ModulePendingPage";
import { ProtectedRoute } from "@/features/auth/components/ProtectedRoute";
import { LoginPage } from "@/features/auth/pages/LoginPage";
import { DashboardPage } from "@/features/dashboard/pages/DashboardPage";
import { CategoriesPage } from "@/features/catalogue/pages/CategoriesPage";
import { ProductsPage } from "@/features/catalogue/pages/ProductsPage";
import { WarehousesPage } from "@/features/warehouses/pages/WarehousesPage";
import { InventoryBalancesPage } from "@/features/inventory/pages/InventoryBalancesPage";
import { InventoryMovementsPage } from "@/features/inventory/pages/InventoryMovementsPage";
import { InventoryAdjustmentsPage } from "@/features/inventory/pages/InventoryAdjustmentsPage";
import { InventoryTransfersPage } from "@/features/inventory/pages/InventoryTransfersPage";
import { SuppliersPage } from "@/features/suppliers/pages/SuppliersPage";
import { PurchaseOrdersPage } from "@/features/purchasing/pages/PurchaseOrdersPage";
import { GoodsReceivingPage } from "@/features/purchasing/pages/GoodsReceivingPage";
import { CustomersPage } from "@/features/customers/pages/CustomersPage";
import { SalesOrdersPage } from "@/features/sales/pages/SalesOrdersPage";
import { SalesDeliveriesPage } from "@/features/sales/pages/SalesDeliveriesPage";
import { AuditLogsPage } from "@/features/audit/pages/AuditLogsPage";
import { UsersPage } from "@/features/users/pages/UsersPage";

export const router = createBrowserRouter([
  {
    path: "/login",
    element: <AuthLayout />,
    children: [
      {
        index: true,
        element: <LoginPage />,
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
            element: <DashboardPage />,
          },
          {
            path: "catalogue/categories",
            element: <CategoriesPage />,
          },
          {
            path: "catalogue/products",
            element: <ProductsPage />,
          },
          {
            path: "warehouses",
            element: <WarehousesPage />,
          },
          {
            path: "inventory/balances",
            element: <InventoryBalancesPage />,
          },
          {
            path: "inventory/movements",
            element: <InventoryMovementsPage />,
          },
          {
            path: "inventory/adjustments",
            element: <InventoryAdjustmentsPage />,
          },
          {
            path: "inventory/transfers",
            element: <InventoryTransfersPage />,
          },
          {
            path: "suppliers",
            element: <SuppliersPage />,
          },
          {
            path: "purchasing/orders",
            element: <PurchaseOrdersPage />,
          },
          {
            path: "purchasing/receiving",
            element: <GoodsReceivingPage />,
          },
          {
            path: "customers",
            element: <CustomersPage />,
          },
          {
            path: "sales/orders",
            element: <SalesOrdersPage />,
          },
          {
            path: "sales/deliveries",
            element: <SalesDeliveriesPage />,
          },
          {
            path: "audit-logs",
            element: <AuditLogsPage />,
          },
          {
            path: "users",
            element: <UsersPage />,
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
