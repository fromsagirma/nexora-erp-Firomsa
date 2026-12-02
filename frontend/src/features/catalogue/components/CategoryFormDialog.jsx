import { useEffect } from "react";
import { useForm } from "react-hook-form";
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
import { FormActions } from "@/components/shared/FormActions";
import { FormField } from "@/components/shared/FormField";
import { categorySchema } from "@/features/catalogue/schemas/category.schema";
import {
  useCreateCategory,
  useUpdateCategory,
} from "@/features/catalogue/catalogue.queries";

function CategoryFormDialog({ open, onOpenChange, category = null, onSuccess }) {
  const isEditing = Boolean(category);
  const createMutation = useCreateCategory();
  const updateMutation = useUpdateCategory();
  const activeMutation = isEditing ? updateMutation : createMutation;
  const { reset: resetCreateMutation } = createMutation;
  const { reset: resetUpdateMutation } = updateMutation;

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: "",
      description: "",
    },
  });

  useEffect(() => {
    if (open) {
      resetCreateMutation();
      resetUpdateMutation();
      reset({
        name: category?.name ?? "",
        description: category?.description ?? "",
      });
    }
  }, [open, category, reset, resetCreateMutation, resetUpdateMutation]);

  const onSubmit = async (values) => {
    const payload = {
      name: values.name.trim(),
      ...(values.description?.trim() ? { description: values.description.trim() } : {}),
    };

    try {
      const response = isEditing
        ? await updateMutation.mutateAsync({ id: category.id, payload })
        : await createMutation.mutateAsync(payload);

      onOpenChange(false);
      onSuccess?.(
        response?.message ||
          (isEditing ? "Category updated successfully." : "Category created successfully.")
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
          <DialogTitle>{isEditing ? "Edit Category" : "New Category"}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update the category name and optional description."
              : "Create a product category to organize catalogue items."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          {serverError ? (
            <Alert variant="destructive">
              <AlertTitle>Unable to save category</AlertTitle>
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          ) : null}

          <FormField label="Category name" required error={errors.name?.message}>
            <Input
              placeholder="e.g. Electronics"
              disabled={pending}
              {...register("name")}
            />
          </FormField>

          <FormField
            label="Description"
            description="Optional summary (up to 255 characters)."
            error={errors.description?.message}
          >
            <Input
              placeholder="Short category description"
              disabled={pending}
              {...register("description")}
            />
          </FormField>

          <FormActions
            onCancel={() => onOpenChange(false)}
            submitLabel={isEditing ? "Save changes" : "Create category"}
            submittingLabel={isEditing ? "Saving..." : "Creating..."}
            isSubmitting={pending}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { CategoryFormDialog };
