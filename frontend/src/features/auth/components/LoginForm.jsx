import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, LogIn } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/shared/FormField";
import { PasswordInput } from "@/features/auth/components/PasswordInput";
import { loginSchema } from "@/features/auth/schemas/login.schema";
import { authAdapter, mapAuthError } from "@/features/auth/auth.adapter";
import { useAuthStore } from "@/features/auth/auth.store";

function LoginForm({ onAuthenticated }) {
  const authError = useAuthStore((state) => state.error);
  const setError = useAuthStore((state) => state.setError);
  const clearError = useAuthStore((state) => state.clearError);
  const setAuthenticated = useAuthStore((state) => state.setAuthenticated);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const onSubmit = async (values) => {
    clearError();
    try {
      const session = await authAdapter.login(values);
      setAuthenticated(session);
      onAuthenticated?.();
    } catch (error) {
      setError(mapAuthError(error, "login"));
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {authError ? (
        <Alert variant="destructive">
          <AlertTitle>Sign-in failed</AlertTitle>
          <AlertDescription>{authError}</AlertDescription>
        </Alert>
      ) : null}

      <FormField
        label="Email address"
        required
        error={errors.email?.message}
      >
        <Input
          type="email"
          autoComplete="email"
          placeholder="name@company.com"
          disabled={isSubmitting}
          {...register("email")}
        />
      </FormField>

      <FormField
        label="Password"
        required
        error={errors.password?.message}
      >
        <PasswordInput
          autoComplete="current-password"
          placeholder="Enter your password"
          disabled={isSubmitting}
          {...register("password")}
        />
      </FormField>

      <Button
        type="submit"
        className="w-full"
        disabled={isSubmitting}
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Signing in...</span>
          </>
        ) : (
          <>
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>Sign in</span>
          </>
        )}
      </Button>
    </form>
  );
}

export { LoginForm };
