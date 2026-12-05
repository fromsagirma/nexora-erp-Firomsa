import { useAuthStore } from "@/features/auth/auth.store";
import { hasAnyPermission, hasPermission } from "@/lib/permissions";

/**
 * Declarative permission gate for UI elements.
 * Fails closed whenever permissions are missing.
 */
function Can({ permission, anyOf, fallback = null, children }) {
  const user = useAuthStore((state) => state.user);

  const allowed = permission
    ? hasPermission(user, permission)
    : Array.isArray(anyOf)
      ? hasAnyPermission(user, anyOf)
      : false;

  return allowed ? children : fallback;
}

export { Can };
