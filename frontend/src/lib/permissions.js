/**
 * Centralized frontend permission and role evaluation helpers.
 *
 * IMPORTANT: Frontend permission checks are for UI/UX visibility only
 * (e.g., hiding inaccessible navigation items). They are NOT a security
 * boundary; the backend remains authoritative for all authorization.
 *
 * All helpers fail closed when user, role, or permission data is missing.
 */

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
