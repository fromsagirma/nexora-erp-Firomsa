import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FormActions } from "@/components/shared/FormActions";
import { FormField } from "@/components/shared/FormField";
import {
  createUserSchema,
  updateUserSchema,
  USER_ROLES,
} from "@/features/users/schemas/user.schema";
import { useCreateUser, useUpdateUser } from "@/features/users/users.queries";

function UserFormDialog({ open, onOpenChange, user = null, onSuccess }) {
  const isEditing = Boolean(user);
  const createMutation = useCreateUser();
  const updateMutation = useUpdateUser();
  const activeMutation = isEditing ? updateMutation : createMutation;
  const { reset: resetCreate } = createMutation;
  const { reset: resetUpdate } = updateMutation;

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(isEditing ? updateUserSchema : createUserSchema),
    defaultValues: {
      fullName: "",
      email: "",
      password: "",
      role: "Warehouse",
      isActive: true,
    },
  });

  useEffect(() => {
    if (open) {
      resetCreate();
      resetUpdate();
      if (user) {
        reset({
          fullName: user.fullName ?? "",
          email: user.email ?? "",
          password: "",
          role: user.role ?? "Warehouse",
          isActive: typeof user.isActive === "boolean" ? user.isActive : true,
        });
      } else {
        reset({
          fullName: "",
          email: "",
          password: "",
          role: "Warehouse",
          isActive: true,
        });
      }
    }
  }, [open, user, reset, resetCreate, resetUpdate]);

  const onSubmit = async (values) => {
    try {
      const response = isEditing
        ? await updateMutation.mutateAsync({
            id: user.id,
            payload: {
              fullName: values.fullName.trim(),
              role: values.role,
              isActive: Boolean(values.isActive),
            },
          })
        : await createMutation.mutateAsync({
            fullName: values.fullName.trim(),
            email: values.email.trim().toLowerCase(),
            password: values.password,
            role: values.role,
          });
      onOpenChange(false);
      onSuccess?.(response?.message || "Employee saved.");
    } catch {
      // Surfaced via activeMutation.error
    }
  };

  const pending = isSubmitting || activeMutation.isPending;
  const serverError = activeMutation.error?.message;

  return (
    <Dialog open={open} onOpenChange={pending ? undefined : onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit Employee" : "New Employee"}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? `Update role and account details for ${user.email}.`
              : "Create an employee account with role-based permissions."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          {serverError ? (
            <Alert variant="destructive">
              <AlertTitle>Unable to save employee</AlertTitle>
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          ) : null}

          <FormField label="Full name" required error={errors.fullName?.message}>
            <Input
              placeholder="e.g. Jane Doe"
              disabled={pending}
              {...register("fullName")}
            />
          </FormField>

          {!isEditing ? (
            <>
              <FormField label="Email" required error={errors.email?.message}>
                <Input
                  type="email"
                  placeholder="jane@nexora.com"
                  disabled={pending}
                  {...register("email")}
                />
              </FormField>
              <FormField label="Temporary password" required error={errors.password?.message}>
                <Input
                  type="password"
                  placeholder="Minimum 12 characters"
                  disabled={pending}
                  {...register("password")}
                />
              </FormField>
            </>
          ) : null}

          <FormField label="Role" required error={errors.role?.message}>
            {({ id }) => (
              <Controller
                name="role"
                control={control}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange} disabled={pending}>
                    <SelectTrigger id={id}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {USER_ROLES.map((r) => (
                        <SelectItem key={r} value={r}>
                          {r}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            )}
          </FormField>

          {isEditing ? (
            <FormField label="Status" error={errors.isActive?.message}>
              {({ id }) => (
                <Controller
                  name="isActive"
                  control={control}
                  render={({ field }) => (
                    <Select
                      value={field.value ? "true" : "false"}
                      onValueChange={(v) => field.onChange(v === "true")}
                      disabled={pending}
                    >
                      <SelectTrigger id={id}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="true">Active</SelectItem>
                        <SelectItem value="false">Inactive</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              )}
            </FormField>
          ) : null}

          <FormActions
            onCancel={() => onOpenChange(false)}
            submitLabel={isEditing ? "Save changes" : "Create employee"}
            isSubmitting={pending}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { UserFormDialog };
