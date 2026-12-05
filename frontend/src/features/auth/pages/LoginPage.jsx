import { Navigate, useLocation, useNavigate } from "react-router";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  AuthBranding,
  AuthBrandingCompact,
} from "@/features/auth/components/AuthBranding";
import { LoginForm } from "@/features/auth/components/LoginForm";
import { AUTH_DEFAULT_REDIRECT, AUTH_STATUS } from "@/features/auth/auth.constants";
import { useAuthStore } from "@/features/auth/auth.store";

function LoginPage() {
  const status = useAuthStore((state) => state.status);
  const location = useLocation();
  const navigate = useNavigate();
  const redirectTo = location.state?.from || AUTH_DEFAULT_REDIRECT;

  if (status === AUTH_STATUS.AUTHENTICATED) {
    return <Navigate to={redirectTo} replace />;
  }

  return (
    <Card className="overflow-hidden border-border/80 shadow-xl md:grid md:grid-cols-[1.08fr_1fr]">
      <AuthBranding />

      <div className="flex flex-col justify-between bg-card">
        <div className="flex flex-1 flex-col justify-center p-6 sm:p-8 lg:p-10">
          <div className="mx-auto w-full max-w-sm space-y-6">
            <div className="space-y-4">
              <AuthBrandingCompact />
              <Separator className="md:hidden" />
              <div className="space-y-1.5 text-center">
                <h2 className="text-2xl font-semibold tracking-tight text-card-foreground">
                  Sign in to your account
                </h2>
                <p className="text-sm text-muted-foreground">
                  Enter your work email and password to access Nexora ERP.
                </p>
              </div>
            </div>

            <LoginForm
              onAuthenticated={() => navigate(redirectTo, { replace: true })}
            />
          </div>
        </div>

        <div className="border-t border-border bg-surface-soft/50 px-6 py-3.5 text-center text-xs text-muted-foreground sm:px-8 lg:px-10">
          <p>Nexora ERP &bull; Authorized personnel only</p>
        </div>
      </div>
    </Card>
  );
}

export { LoginPage };
