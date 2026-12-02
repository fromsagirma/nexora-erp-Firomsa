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
import { productSchema } from "@/features/catalogue/schemas/product.schema";
import {
  useCategories,
  useCreateProduct,
  useUpdateProduct,
} from "@/features/catalogue/catalogue.queries";

function ProductFormDialog({ open, onOpenChange, product = null, onSuccess }) {
  const isEditing = Boolean(product);
  const createMutation = useCreateProduct();
  const updateMutation = useUpdateProduct();
  const activeMutation = isEditing ? updateMutation : createMutation;
  const { reset: resetCreateMutation } = createMutation;
  const { reset: resetUpdateMutation } = updateMutation;

  const categoriesQuery = useCategories({
    page: 1,
    limit: 50,
    sort: "name ASC",
  });
  const categories = categoriesQuery.data?.items ?? [];

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(productSchema),
    defaultValues: {
      sku: "",
      name: "",
      description: "",
      unit: "piece",
      unitPrice: "0.00",
      categoryId: "",
      isActive: true,
    },
  });

  useEffect(() => {
    if (open) {
      resetCreateMutation();
      resetUpdateMutation();
      reset({
        sku: product?.sku ?? "",
        name: product?.name ?? "",
        description: product?.description ?? "",
        unit: product?.unit ?? "piece",
        unitPrice:
          product?.unitPrice !== undefined && product?.unitPrice !== null
            ? String(product.unitPrice)
            : "0.00",
        categoryId: product?.categoryId ?? "",
        isActive: typeof product?.isActive === "boolean" ? product.isActive : true,
      });
    }
  }, [open, product, reset, resetCreateMutation, resetUpdateMutation]);

  const onSubmit = async (values) => {
    const payload = {
      sku: values.sku.trim(),
      name: values.name.trim(),
      categoryId: values.categoryId,
      isActive: Boolean(values.isActive),
      ...(values.description?.trim() ? { description: values.description.trim() } : {}),
      ...(values.unit?.trim() ? { unit: values.unit.trim() } : {}),
      ...(values.unitPrice?.trim() ? { unitPrice: values.unitPrice.trim() } : {}),
    };

    try {
      const response = isEditing
        ? await updateMutation.mutateAsync({ id: product.id, payload })
        : await createMutation.mutateAsync(payload);

      onOpenChange(false);
      onSuccess?.(
        response?.message ||
          (isEditing ? "Product updated successfully." : "Product created successfully.")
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
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit Product" : "New Product"}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update product attributes and category assignment."
              : "Register a new SKU in the product catalogue."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          {serverError ? (
            <Alert variant="destructive">
              <AlertTitle>Unable to save product</AlertTitle>
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          ) : null}

          {!categoriesQuery.isPending && categories.length === 0 ? (
            <Alert variant="warning">
              <AlertTitle>No categories available</AlertTitle>
              <AlertDescription>
                Create at least one category before adding products.
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="SKU" required error={errors.sku?.message}>
              <Input
                placeholder="e.g. SKU-1001"
                disabled={pending}
                {...register("sku")}
              />
            </FormField>

            <FormField label="Category" required error={errors.categoryId?.message}>
              {({ id, "aria-invalid": ariaInvalid, "aria-describedby": ariaDescribedBy }) => (
                <Controller
                  name="categoryId"
                  control={control}
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={pending || categories.length === 0}
                    >
                      <SelectTrigger
                        id={id}
                        aria-invalid={ariaInvalid}
                        aria-describedby={ariaDescribedBy}
                      >
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        {categories.map((cat) => (
                          <SelectItem key={cat.id} value={cat.id}>
                            {cat.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              )}
            </FormField>
          </div>

          <FormField label="Product name" required error={errors.name?.message}>
            <Input
              placeholder="e.g. Wireless Barcode Scanner"
              disabled={pending}
              {...register("name")}
            />
          </FormField>

          <FormField
            label="Description"
            description="Optional product specification or summary."
            error={errors.description?.message}
          >
            <Input
              placeholder="Optional description"
              disabled={pending}
              {...register("description")}
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Unit"
              description="Default: piece (max 30 chars)."
              error={errors.unit?.message}
            >
              <Input
                placeholder="piece"
                disabled={pending}
                {...register("unit")}
              />
            </FormField>

            <FormField
              label="Unit Price (USD)"
              description="Non-negative decimal (up to 2 decimals)."
              error={errors.unitPrice?.message}
            >
              <Input
                inputMode="decimal"
                placeholder="0.00"
                disabled={pending}
                {...register("unitPrice")}
              />
            </FormField>
          </div>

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
            submitLabel={isEditing ? "Save changes" : "Create product"}
            submittingLabel={isEditing ? "Saving..." : "Creating..."}
            isSubmitting={pending}
            disabled={categories.length === 0}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { ProductFormDialog };
