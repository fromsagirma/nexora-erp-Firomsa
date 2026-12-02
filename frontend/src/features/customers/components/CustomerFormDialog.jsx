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
import { customerSchema } from "@/features/customers/schemas/customer.schema";
import {
  useCreateCustomer,
  useUpdateCustomer,
} from "@/features/customers/customers.queries";

function CustomerFormDialog({ open, onOpenChange, mode, customer = null, onSuccess }) {
  const isEditing = Boolean(customer);
  const createMutation = useCreateCustomer(mode);
  const updateMutation = useUpdateCustomer(mode);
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
    resolver: zodResolver(customerSchema),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      address: "",
      isActive: true,
    },
  });

  useEffect(() => {
    if (open) {
      resetCreate();
      resetUpdate();
      reset({
        name: customer?.name ?? "",
        email: customer?.email ?? "",
        phone: customer?.phone ?? "",
        address: customer?.address ?? "",
        isActive: typeof customer?.isActive === "boolean" ? customer.isActive : true,
      });
    }
  }, [open, customer, reset, resetCreate, resetUpdate]);

  const onSubmit = async (values) => {
    const payload = {
      name: values.name.trim(),
      email: values.email?.trim() || "",
      phone: values.phone?.trim() || "",
      address: values.address?.trim() || "",
      isActive: Boolean(values.isActive),
    };

    try {
      const response = isEditing
        ? await updateMutation.mutateAsync({ id: customer.id, payload })
        : await createMutation.mutateAsync(payload);

      onOpenChange(false);
      onSuccess?.(response?.message || "Customer saved.");
    } catch {
      // Error surfaced via activeMutation.error
    }
  };

  const pending = isSubmitting || activeMutation.isPending;
  const serverError = activeMutation.error?.message;

  return (
    <Dialog open={open} onOpenChange={pending ? undefined : onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit Customer" : "New Customer"}</DialogTitle>
          <DialogDescription>
            {mode === "demo"
              ? "Demo Mode: changes are stored in-memory only."
              : "Manage customer account and contact details."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          {serverError ? (
            <Alert variant="destructive">
              <AlertTitle>Unable to save customer</AlertTitle>
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          ) : null}

          <FormField label="Customer name" required error={errors.name?.message}>
            <Input
              placeholder="e.g. Horizon Retail Group"
              disabled={pending}
              {...register("name")}
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Email" error={errors.email?.message}>
              <Input
                type="email"
                placeholder="orders@customer.com"
                disabled={pending}
                {...register("email")}
              />
            </FormField>
            <FormField label="Phone" error={errors.phone?.message}>
              <Input placeholder="+1-555-0200" disabled={pending} {...register("phone")} />
            </FormField>
          </div>

          <FormField label="Address" error={errors.address?.message}>
            <Input placeholder="Street, City, State" disabled={pending} {...register("address")} />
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
            submitLabel={isEditing ? "Save changes" : "Create customer"}
            isSubmitting={pending}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { CustomerFormDialog };
