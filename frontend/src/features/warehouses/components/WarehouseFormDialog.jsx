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
import { warehouseSchema } from "@/features/warehouses/schemas/warehouse.schema";
import {
  useCreateWarehouse,
  useUpdateWarehouse,
} from "@/features/warehouses/warehouses.queries";

function WarehouseFormDialog({ open, onOpenChange, warehouse = null, onSuccess }) {
  const isEditing = Boolean(warehouse);
  const createMutation = useCreateWarehouse();
  const updateMutation = useUpdateWarehouse();
  const activeMutation = isEditing ? updateMutation : createMutation;
  const { reset: resetCreateMutation } = createMutation;
  const { reset: resetUpdateMutation } = updateMutation;

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(warehouseSchema),
    defaultValues: {
      name: "",
      location: "",
      isActive: true,
    },
  });

  useEffect(() => {
    if (open) {
      resetCreateMutation();
      resetUpdateMutation();
      reset({
        name: warehouse?.name ?? "",
        location: warehouse?.location ?? "",
        isActive: typeof warehouse?.isActive === "boolean" ? warehouse.isActive : true,
      });
    }
  }, [open, warehouse, reset, resetCreateMutation, resetUpdateMutation]);

  const onSubmit = async (values) => {
    const trimmedLocation = values.location?.trim() || "";
    const payload = {
      name: values.name.trim(),
      location: trimmedLocation || null,
      isActive: Boolean(values.isActive),
    };

    try {
      const response = isEditing
        ? await updateMutation.mutateAsync({ id: warehouse.id, payload })
        : await createMutation.mutateAsync(payload);

      onOpenChange(false);
      onSuccess?.(
        response?.message ||
          (isEditing ? "Warehouse updated successfully." : "Warehouse created successfully.")
      );
    } catch (error) {
      if (Array.isArray(error?.errors)) {
        for (const issue of error.errors) {
          if (issue?.field && issue?.message) {
            setError(issue.field, { type: "server", message: issue.message });
          }
        }
      }
    }
  };

  const serverError = activeMutation.error?.message;
  const pending = isSubmitting || activeMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={pending ? undefined : onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit Warehouse" : "New Warehouse"}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update warehouse name, location, and active status."
              : "Register a storage facility in Nexora ERP."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          {serverError ? (
            <Alert variant="destructive">
              <AlertTitle>Unable to save warehouse</AlertTitle>
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          ) : null}

          <FormField label="Warehouse name" required error={errors.name?.message}>
            <Input
              placeholder="e.g. Main Warehouse"
              disabled={pending}
              {...register("name")}
            />
          </FormField>

          <FormField
            label="Location"
            description="Optional address or facility note (max 255 chars)."
            error={errors.location?.message}
          >
            <Input
              placeholder="e.g. Head Office"
              disabled={pending}
              {...register("location")}
            />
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
                      onValueChange={(val) => field.onChange(val === "true")}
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
            submitLabel={isEditing ? "Save changes" : "Create warehouse"}
            submittingLabel={isEditing ? "Saving..." : "Creating..."}
            isSubmitting={pending}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { WarehouseFormDialog };
