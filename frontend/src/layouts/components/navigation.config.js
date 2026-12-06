import {
  ArrowLeftRight,
  Boxes,
  Building2,
  ClipboardList,
  FileText,
  LayoutDashboard,
  PackageCheck,
  Scale,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Tags,
  Truck,
  Users,
  Warehouse,
} from "lucide-react";
import { PERMISSIONS } from "@/lib/permissions";

export const NAVIGATION_ITEMS = [
  {
    id: "dashboard",
    label: "Dashboard",
    to: "/",
    icon: LayoutDashboard,
    permission: PERMISSIONS.DASHBOARD_VIEW,
  },
  {
    id: "catalogue",
    label: "Catalogue",
    icon: Boxes,
    children: [
      {
        id: "categories",
        label: "Categories",
        to: "/catalogue/categories",
        icon: Tags,
        permission: PERMISSIONS.CATALOGUE_VIEW,
      },
      {
        id: "products",
        label: "Products",
        to: "/catalogue/products",
        icon: Boxes,
        permission: PERMISSIONS.CATALOGUE_VIEW,
      },
    ],
  },
  {
    id: "warehouses",
    label: "Warehouses",
    to: "/warehouses",
    icon: Warehouse,
    permission: PERMISSIONS.WAREHOUSES_VIEW,
  },
  {
    id: "inventory",
    label: "Inventory",
    icon: ClipboardList,
    children: [
      {
        id: "inventory-balances",
        label: "Balances",
        to: "/inventory/balances",
        icon: Scale,
        permission: PERMISSIONS.INVENTORY_BALANCES_VIEW,
      },
      {
        id: "inventory-movements",
        label: "Movements",
        to: "/inventory/movements",
        icon: ArrowLeftRight,
        permission: PERMISSIONS.INVENTORY_MOVEMENTS_VIEW,
      },
      {
        id: "inventory-adjustments",
        label: "Adjustments",
        to: "/inventory/adjustments",
        icon: SlidersHorizontal,
        permission: PERMISSIONS.INVENTORY_ADJUSTMENTS_VIEW,
      },
      {
        id: "inventory-transfers",
        label: "Transfers",
        to: "/inventory/transfers",
        icon: Truck,
        permission: PERMISSIONS.INVENTORY_TRANSFERS_CREATE,
      },
    ],
  },
  {
    id: "suppliers",
    label: "Suppliers",
    to: "/suppliers",
    icon: Truck,
    permission: PERMISSIONS.SUPPLIERS_VIEW,
  },
  {
    id: "purchasing",
    label: "Purchasing",
    icon: ShoppingBag,
    children: [
      {
        id: "purchasing-orders",
        label: "Purchase Orders",
        to: "/purchasing/orders",
        icon: ClipboardList,
        permission: PERMISSIONS.PURCHASING_ORDERS_VIEW,
      },
      {
        id: "purchasing-receiving",
        label: "Goods Receiving",
        to: "/purchasing/receiving",
        icon: PackageCheck,
        permission: PERMISSIONS.PURCHASING_RECEIPTS_VIEW,
      },
      {
        id: "purchasing-invoices",
        label: "Supplier Invoices",
        to: "/purchasing/invoices",
        icon: FileText,
        permission: PERMISSIONS.PURCHASING_INVOICES_VIEW,
      },
    ],
  },
  {
    id: "customers",
    label: "Customers",
    to: "/customers",
    icon: Building2,
    permission: PERMISSIONS.CUSTOMERS_VIEW,
  },
  {
    id: "sales",
    label: "Sales",
    icon: ShoppingCart,
    children: [
      {
        id: "sales-orders",
        label: "Sales Orders",
        to: "/sales/orders",
        icon: ClipboardList,
        permission: PERMISSIONS.SALES_ORDERS_VIEW,
      },
      {
        id: "sales-deliveries",
        label: "Order Fulfillment",
        to: "/sales/deliveries",
        icon: PackageCheck,
        permission: PERMISSIONS.SALES_ORDERS_FULFILL,
      },
      {
        id: "sales-invoices",
        label: "Sales Invoices",
        to: "/sales/invoices",
        icon: FileText,
        permission: PERMISSIONS.SALES_INVOICES_VIEW,
      },
    ],
  },
  {
    id: "audit-logs",
    label: "Audit Logs",
    to: "/audit-logs",
    icon: ShieldCheck,
    permission: PERMISSIONS.AUDIT_VIEW,
  },
  {
    id: "users",
    label: "Users",
    to: "/users",
    icon: Users,
    permission: PERMISSIONS.USERS_VIEW,
  },
];

export const ROUTE_BREADCRUMBS = {
  "/": [{ label: "Dashboard" }],
  "/catalogue/categories": [
    { label: "Dashboard", to: "/" },
    { label: "Catalogue" },
    { label: "Categories" },
  ],
  "/catalogue/products": [
    { label: "Dashboard", to: "/" },
    { label: "Catalogue" },
    { label: "Products" },
  ],
  "/warehouses": [
    { label: "Dashboard", to: "/" },
    { label: "Warehouses" },
  ],
  "/inventory/balances": [
    { label: "Dashboard", to: "/" },
    { label: "Inventory" },
    { label: "Balances" },
  ],
  "/inventory/movements": [
    { label: "Dashboard", to: "/" },
    { label: "Inventory" },
    { label: "Movements" },
  ],
  "/inventory/adjustments": [
    { label: "Dashboard", to: "/" },
    { label: "Inventory" },
    { label: "Adjustments" },
  ],
  "/inventory/transfers": [
    { label: "Dashboard", to: "/" },
    { label: "Inventory" },
    { label: "Transfers" },
  ],
  "/suppliers": [
    { label: "Dashboard", to: "/" },
    { label: "Suppliers" },
  ],
  "/purchasing/orders": [
    { label: "Dashboard", to: "/" },
    { label: "Purchasing" },
    { label: "Purchase Orders" },
  ],
  "/purchasing/receiving": [
    { label: "Dashboard", to: "/" },
    { label: "Purchasing" },
    { label: "Goods Receiving" },
  ],
  "/purchasing/invoices": [
    { label: "Dashboard", to: "/" },
    { label: "Purchasing" },
    { label: "Supplier Invoices" },
  ],
  "/customers": [
    { label: "Dashboard", to: "/" },
    { label: "Customers" },
  ],
  "/sales/orders": [
    { label: "Dashboard", to: "/" },
    { label: "Sales" },
    { label: "Sales Orders" },
  ],
  "/sales/deliveries": [
    { label: "Dashboard", to: "/" },
    { label: "Sales" },
    { label: "Order Fulfillment" },
  ],
  "/sales/invoices": [
    { label: "Dashboard", to: "/" },
    { label: "Sales" },
    { label: "Sales Invoices" },
  ],
  "/audit-logs": [
    { label: "Dashboard", to: "/" },
    { label: "Audit Logs" },
  ],
  "/users": [
    { label: "Dashboard", to: "/" },
    { label: "Users" },
  ],
};
