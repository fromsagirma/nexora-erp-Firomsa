/**
 * Centralized frontend permission and role evaluation helpers.
 *
 * IMPORTANT: Frontend permission checks are for UI/UX visibility only
 * (e.g., hiding inaccessible navigation items). They are NOT a security
 * boundary; the backend remains authoritative for all authorization.
 *
 * All helpers fail closed when user, role, or permission data is missing.
 */

export const PERMISSIONS = {
  DASHBOARD_VIEW: "dashboard.view",
  DASHBOARD_PURCHASING_VIEW: "dashboard.purchasing.view",
  CATALOGUE_VIEW: "catalogue.view",
  CATALOGUE_MANAGE: "catalogue.manage",
  WAREHOUSES_VIEW: "warehouses.view",
  WAREHOUSES_MANAGE: "warehouses.manage",
  INVENTORY_BALANCES_VIEW: "inventory.balances.view",
  INVENTORY_MOVEMENTS_VIEW: "inventory.movements.view",
  INVENTORY_ADJUSTMENTS_VIEW: "inventory.adjustments.view",
  INVENTORY_ADJUSTMENTS_CREATE: "inventory.adjustments.create",
  INVENTORY_ADJUSTMENTS_DIRECT: "inventory.adjustments.direct",
  INVENTORY_ADJUSTMENTS_APPROVE: "inventory.adjustments.approve",
  INVENTORY_TRANSFERS_CREATE: "inventory.transfers.create",
  SUPPLIERS_VIEW: "suppliers.view",
  SUPPLIERS_MANAGE: "suppliers.manage",
  PURCHASING_ORDERS_VIEW: "purchasing.orders.view",
  PURCHASING_ORDERS_MANAGE: "purchasing.orders.manage",
  PURCHASING_RECEIPTS_VIEW: "purchasing.receipts.view",
  PURCHASING_RECEIPTS_CREATE: "purchasing.receipts.create",
  PURCHASING_INVOICES_VIEW: "purchasing.invoices.view",
  PURCHASING_INVOICES_CREATE: "purchasing.invoices.create",
  PURCHASING_INVOICES_APPROVE: "purchasing.invoices.approve",
  PURCHASING_INVOICES_VOID: "purchasing.invoices.void",
  CUSTOMERS_VIEW: "customers.view",
  CUSTOMERS_CREATE: "customers.create",
  CUSTOMERS_UPDATE: "customers.update",
  SALES_ORDERS_VIEW: "sales.orders.view",
  SALES_ORDERS_CREATE: "sales.orders.create",
  SALES_ORDERS_UPDATE: "sales.orders.update",
  SALES_ORDERS_CONFIRM: "sales.orders.confirm",
  SALES_ORDERS_CANCEL: "sales.orders.cancel",
  SALES_ORDERS_FULFILL: "sales.orders.fulfill",
  SALES_INVOICES_VIEW: "sales.invoices.view",
  SALES_INVOICES_CREATE: "sales.invoices.create",
  SALES_INVOICES_VOID: "sales.invoices.void",
  PAYMENTS_CUSTOMER_VIEW: "payments.customer.view",
  PAYMENTS_CUSTOMER_RECORD: "payments.customer.record",
  PAYMENTS_CUSTOMER_REVERSE: "payments.customer.reverse",
  PAYMENTS_SUPPLIER_VIEW: "payments.supplier.view",
  PAYMENTS_SUPPLIER_RECORD: "payments.supplier.record",
  PAYMENTS_SUPPLIER_REVERSE: "payments.supplier.reverse",
  REPORTS_SALES_EXPORT: "reports.sales.export",
  REPORTS_STOCK_EXPORT: "reports.stock.export",
  AUDIT_VIEW: "audit.view",
  USERS_VIEW: "users.view",
  USERS_MANAGE: "users.manage",
};

export function getUserPermissions(user) {
  if (!user || !Array.isArray(user.permissions)) {
    return [];
  }
  return user.permissions;
}

export function hasPermission(user, requiredPermission) {
  if (!user || !requiredPermission) {
    return false;
  }
  return getUserPermissions(user).includes(requiredPermission);
}

export function hasAnyPermission(user, requiredPermissions) {
  if (!user || !Array.isArray(requiredPermissions) || requiredPermissions.length === 0) {
    return false;
  }
  const permissions = getUserPermissions(user);
  return requiredPermissions.some((permission) => permissions.includes(permission));
}

export function hasRole(user, allowedRoles) {
  if (!user?.role || !Array.isArray(allowedRoles) || allowedRoles.length === 0) {
    return false;
  }
  return allowedRoles.includes(user.role);
}
