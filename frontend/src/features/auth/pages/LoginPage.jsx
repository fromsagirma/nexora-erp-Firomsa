import { Navigate, useLocation, useNavigate } from "react-router";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { AuthBranding } from "@/features/auth/components/AuthBranding";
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
    <Card className="shadow-md">
      <CardHeader className="space-y-4">
        <AuthBranding />
        <Separator />
        <div className="space-y-1">
          <CardTitle className="text-xl">Sign in to your account</CardTitle>
          <CardDescription>
            Enter your work email and password to access Nexora ERP.
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent>
        <LoginForm
          onAuthenticated={() => navigate(redirectTo, { replace: true })}
        />
      </CardContent>

      <CardFooter className="flex-col items-start gap-1 border-t border-border bg-surface-soft/50 px-6 py-3 text-xs text-muted-foreground">
        <p>Nexora ERP &bull; Authorized personnel only</p>
      </CardFooter>
    </Card>
  );
}

export { LoginPage };
