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
import { supplierSchema } from "@/features/suppliers/schemas/supplier.schema";
import {
  useCreateSupplier,
  useUpdateSupplier,
} from "@/features/suppliers/suppliers.queries";

function SupplierFormDialog({ open, onOpenChange, mode, supplier = null, onSuccess }) {
  const isEditing = Boolean(supplier);
  const createMutation = useCreateSupplier(mode);
  const updateMutation = useUpdateSupplier(mode);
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
    resolver: zodResolver(supplierSchema),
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
        name: supplier?.name ?? "",
        email: supplier?.email ?? "",
        phone: supplier?.phone ?? "",
        address: supplier?.address ?? "",
        isActive: typeof supplier?.isActive === "boolean" ? supplier.isActive : true,
      });
    }
  }, [open, supplier, reset, resetCreate, resetUpdate]);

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
        ? await updateMutation.mutateAsync({ id: supplier.id, payload })
        : await createMutation.mutateAsync(payload);

      onOpenChange(false);
      onSuccess?.(response?.message || "Supplier saved.");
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
          <DialogTitle>{isEditing ? "Edit Supplier" : "New Supplier"}</DialogTitle>
          <DialogDescription>
            {mode === "demo"
              ? "Demo Mode: changes are stored in-memory only."
              : "Manage vendor contact details."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          {serverError ? (
            <Alert variant="destructive">
              <AlertTitle>Unable to save supplier</AlertTitle>
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          ) : null}

          <FormField label="Supplier name" required error={errors.name?.message}>
            <Input placeholder="e.g. Apex Industrial Supply Co." disabled={pending} {...register("name")} />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Email" error={errors.email?.message}>
              <Input type="email" placeholder="orders@supplier.com" disabled={pending} {...register("email")} />
            </FormField>
            <FormField label="Phone" error={errors.phone?.message}>
              <Input placeholder="+1-555-0100" disabled={pending} {...register("phone")} />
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
            submitLabel={isEditing ? "Save changes" : "Create supplier"}
            isSubmitting={pending}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { SupplierFormDialog };
