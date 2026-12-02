import { Navigate, Outlet, useLocation } from "react-router";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { AUTH_STATUS } from "@/features/auth/auth.constants";
import { useAuthStore } from "@/features/auth/auth.store";

function ProtectedRoute() {
  const status = useAuthStore((state) => state.status);
  const isInitializing = useAuthStore((state) => state.isInitializing);
  const sessionError = useAuthStore((state) => state.sessionError);
  const initializeSession = useAuthStore((state) => state.initializeSession);
  const location = useLocation();

  if (status === AUTH_STATUS.INITIALIZING || isInitializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <LoadingState label="Verifying session..." />
      </div>
    );
  }

  if (sessionError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="w-full max-w-md">
          <ErrorState
            title="Session check failed"
            message={sessionError}
            onRetry={initializeSession}
          />
        </div>
      </div>
    );
  }

  if (status !== AUTH_STATUS.AUTHENTICATED) {
    const from = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to="/login" replace state={{ from }} />;
  }

  return <Outlet />;
}

export { ProtectedRoute };
