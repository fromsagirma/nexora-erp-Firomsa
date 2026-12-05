import { ShieldAlert } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/EmptyState";
import { useAuthStore } from "@/features/auth/auth.store";
import { hasAnyPermission, hasPermission } from "@/lib/permissions";

/**
 * Route-level permission guard.
 * Prevents rendering protected pages or firing restricted queries when lacking permission.
 */
function RequirePermission({ permission, anyOf, children }) {
  const user = useAuthStore((state) => state.user);

  const allowed = permission
    ? hasPermission(user, permission)
    : Array.isArray(anyOf)
      ? hasAnyPermission(user, anyOf)
      : false;

  if (!allowed) {
    return (
      <div className="py-12">
        <EmptyState
          icon={ShieldAlert}
          title="Access denied"
          description="You do not have permission to view this page. Contact an administrator if you need access."
          action={
            <Button asChild variant="outline">
              <Link to="/">Return to Dashboard</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return children;
}

export { RequirePermission };
