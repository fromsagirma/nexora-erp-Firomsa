import {
  ArrowLeftRight,
  Boxes,
  Building2,
  ClipboardList,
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

export const NAVIGATION_ITEMS = [
  {
    id: "dashboard",
    label: "Dashboard",
    to: "/",
    icon: LayoutDashboard,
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
      },
      {
        id: "products",
        label: "Products",
        to: "/catalogue/products",
        icon: Boxes,
      },
    ],
  },
  {
    id: "warehouses",
    label: "Warehouses",
    to: "/warehouses",
    icon: Warehouse,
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
      },
      {
        id: "inventory-movements",
        label: "Movements",
        to: "/inventory/movements",
        icon: ArrowLeftRight,
      },
      {
        id: "inventory-adjustments",
        label: "Adjustments",
        to: "/inventory/adjustments",
        icon: SlidersHorizontal,
      },
      {
        id: "inventory-transfers",
        label: "Transfers",
        to: "/inventory/transfers",
        icon: Truck,
      },
    ],
  },
  {
    id: "suppliers",
    label: "Suppliers",
    to: "/suppliers",
    icon: Truck,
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
      },
      {
        id: "purchasing-receiving",
        label: "Goods Receiving",
        to: "/purchasing/receiving",
        icon: PackageCheck,
      },
    ],
  },
  {
    id: "customers",
    label: "Customers",
    to: "/customers",
    icon: Building2,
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
      },
      {
        id: "sales-deliveries",
        label: "Order Fulfillment",
        to: "/sales/deliveries",
        icon: PackageCheck,
      },
    ],
  },
  {
    id: "audit-logs",
    label: "Audit Logs",
    to: "/audit-logs",
    icon: ShieldCheck,
    roles: ["Admin", "Manager"],
  },
  {
    id: "users",
    label: "Users",
    to: "/users",
    icon: Users,
    roles: ["Admin"],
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
  "/audit-logs": [
    { label: "Dashboard", to: "/" },
    { label: "Audit Logs" },
  ],
  "/users": [
    { label: "Dashboard", to: "/" },
    { label: "Users" },
  ],
};
