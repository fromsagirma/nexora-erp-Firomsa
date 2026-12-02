import { useEffect, useState } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { FormActions } from "@/components/shared/FormActions";
import { FormField } from "@/components/shared/FormField";
import { useWorkflowProducts } from "@/features/inventory/inventory-workflow.queries";
import { useCreatePurchaseOrder } from "@/features/purchasing/purchasing.queries";
import {
  calculateOrderTotals,
  purchaseOrderSchema,
} from "@/features/purchasing/schemas/purchase-order.schema";
import { useSuppliers } from "@/features/suppliers/suppliers.queries";

function PurchaseOrderFormDialog({ open, onOpenChange, mode, onSuccess }) {
  const createMutation = useCreatePurchaseOrder(mode);
  const { reset: resetMutation } = createMutation;

  const suppliersQuery = useSuppliers(mode, { page: 1, limit: 50, isActive: "true" });
  const productsQuery = useWorkflowProducts(mode, { enabled: open });
  const suppliers = suppliersQuery.data?.items ?? [];
  const products = productsQuery.data ?? [];

  const [reviewData, setReviewData] = useState(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(purchaseOrderSchema),
    defaultValues: {
      supplierId: "",
      items: [{ productId: "", quantityOrdered: "1", unitCost: "0.00" }],
    },
  });

  const { fields, append, remove } = useFieldArray({ control, name: "items" });
  const watchedItems = useWatch({ control, name: "items" });
  const totals = calculateOrderTotals(watchedItems);

  useEffect(() => {
    if (open) {
      resetMutation();
      reset({
        supplierId: "",
        items: [{ productId: "", quantityOrdered: "1", unitCost: "0.00" }],
      });
    }
  }, [open, reset, resetMutation]);

  const handleReview = (values) => {
    const supplier = suppliers.find((s) => s.id === values.supplierId);
    const summary = calculateOrderTotals(values.items);
    setReviewData({
      ...values,
      supplierName: supplier?.name ?? values.supplierId,
      ...summary,
    });
  };

  const handleConfirmCreate = async () => {
    if (!reviewData) return;
    try {
      const response = await createMutation.mutateAsync({
        supplierId: reviewData.supplierId,
        items: reviewData.items,
      });
      setReviewData(null);
      onOpenChange(false);
      onSuccess?.(response?.message || "Purchase order created.");
    } catch {
      setReviewData(null);
    }
  };

  const pending = isSubmitting || createMutation.isPending;
  const serverError = createMutation.error?.message;

  return (
    <>
      <Dialog open={open} onOpenChange={pending ? undefined : onOpenChange}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>New Purchase Order</DialogTitle>
            <DialogDescription>
              {mode === "demo"
                ? "Demo Mode: creates a simulated purchase order in-memory."
                : "Create a purchase order with supplier and product line items."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit(handleReview)} noValidate className="space-y-4">
            {serverError ? (
              <Alert variant="destructive">
                <AlertTitle>Unable to create purchase order</AlertTitle>
                <AlertDescription>{serverError}</AlertDescription>
              </Alert>
            ) : null}

            <FormField label="Supplier" required error={errors.supplierId?.message}>
              {({ id, "aria-invalid": ariaInvalid, "aria-describedby": ariaDescribedBy }) => (
                <Controller
                  name="supplierId"
                  control={control}
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange} disabled={pending}>
                      <SelectTrigger
                        id={id}
                        aria-invalid={ariaInvalid}
                        aria-describedby={ariaDescribedBy}
                      >
                        <SelectValue placeholder="Select active supplier" />
                      </SelectTrigger>
                      <SelectContent>
                        {suppliers.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              )}
            </FormField>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-foreground">Line Items</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    append({ productId: "", quantityOrdered: "1", unitCost: "0.00" })
                  }
                  disabled={pending}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add item</span>
                </Button>
              </div>

              {errors.items?.message ? (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {errors.items.message}
                </p>
              ) : null}

              <div className="space-y-3">
                {fields.map((fieldItem, index) => (
                  <div
                    key={fieldItem.id}
                    className="grid gap-3 rounded-md border border-border bg-surface-soft/50 p-3 sm:grid-cols-12"
                  >
                    <div className="sm:col-span-5">
                      <FormField
                        label="Product"
                        required
                        error={errors.items?.[index]?.productId?.message}
                      >
                        {({ id, "aria-invalid": ariaInvalid, "aria-describedby": ariaDescribedBy }) => (
                          <Controller
                            name={`items.${index}.productId`}
                            control={control}
                            render={({ field }) => (
                              <Select
                                value={field.value}
                                onValueChange={field.onChange}
                                disabled={pending}
                              >
                                <SelectTrigger
                                  id={id}
                                  aria-invalid={ariaInvalid}
                                  aria-describedby={ariaDescribedBy}
                                >
                                  <SelectValue placeholder="Select product" />
                                </SelectTrigger>
                                <SelectContent>
                                  {products.map((p) => (
                                    <SelectItem key={p.id} value={p.id}>
                                      {p.name} ({p.sku})
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            )}
                          />
                        )}
                      </FormField>
                    </div>

                    <div className="sm:col-span-3">
                      <FormField
                        label="Qty"
                        required
                        error={errors.items?.[index]?.quantityOrdered?.message}
                      >
                        <Input
                          inputMode="decimal"
                          placeholder="1.000"
                          disabled={pending}
                          {...register(`items.${index}.quantityOrdered`)}
                        />
                      </FormField>
                    </div>

                    <div className="sm:col-span-3">
                      <FormField
                        label="Unit Cost (USD)"
                        required
                        error={errors.items?.[index]?.unitCost?.message}
                      >
                        <Input
                          inputMode="decimal"
                          placeholder="0.00"
                          disabled={pending}
                          {...register(`items.${index}.unitCost`)}
                        />
                      </FormField>
                    </div>

                    <div className="flex items-end justify-end sm:col-span-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove line ${index + 1}`}
                        disabled={pending || fields.length <= 1}
                        onClick={() => remove(index)}
                      >
                        <Trash2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-surface-soft px-4 py-3 text-sm">
              <span className="text-muted-foreground">
                Total Quantity:{" "}
                <span className="font-semibold tabular-nums text-foreground">
                  {totals.totalQuantity}
                </span>
              </span>
              <span className="text-muted-foreground">
                Order Total (USD):{" "}
                <span className="font-semibold tabular-nums text-foreground">
                  ${totals.totalAmount}
                </span>
              </span>
            </div>

            <FormActions
              onCancel={() => onOpenChange(false)}
              submitLabel="Review Purchase Order"
              isSubmitting={pending}
            />
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(reviewData)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setReviewData(null);
        }}
        title={mode === "demo" ? "Confirm Simulated Purchase Order" : "Confirm Purchase Order"}
        description={
          reviewData
            ? `Create purchase order for "${reviewData.supplierName}" with ${reviewData.items.length} line item(s), total quantity ${reviewData.totalQuantity}, and order total $${reviewData.totalAmount} USD?`
            : ""
        }
        confirmLabel={mode === "demo" ? "Simulate Create" : "Confirm & Create"}
        variant="default"
        isConfirming={createMutation.isPending}
        onConfirm={handleConfirmCreate}
      />
    </>
  );
}

export { PurchaseOrderFormDialog };
