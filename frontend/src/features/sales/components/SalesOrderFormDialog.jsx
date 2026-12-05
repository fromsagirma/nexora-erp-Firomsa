import { useEffect, useMemo } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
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
import { FormActions } from "@/components/shared/FormActions";
import { FormField } from "@/components/shared/FormField";
import { useCustomers } from "@/features/customers/customers.queries";
import {
  useCreateSalesOrder,
  useSalesInventoryAvailability,
  useUpdateSalesOrder,
} from "@/features/sales/sales.queries";
import {
  calculateSalesOrderTotals,
  formatUsd,
  salesOrderSchema,
} from "@/features/sales/schemas/sales-order.schema";

const DEFAULT_LINE = {
  productId: "",
  warehouseId: "",
  quantity: "1",
  unitPrice: "",
};

function SalesOrderFormDialog({ open, onOpenChange, mode, order = null, onSuccess }) {
  const isEditing = Boolean(order);
  const createMutation = useCreateSalesOrder(mode);
  const updateMutation = useUpdateSalesOrder(mode);
  const activeMutation = isEditing ? updateMutation : createMutation;
  const { reset: resetCreate } = createMutation;
  const { reset: resetUpdate } = updateMutation;

  const customersQuery = useCustomers(mode, {
    isActive: "true",
    limit: 50,
    sort: "name ASC",
  });
  const availabilityQuery = useSalesInventoryAvailability(mode);

  const customers = useMemo(
    () => customersQuery.data?.items ?? [],
    [customersQuery.data]
  );
  const products = useMemo(
    () => availabilityQuery.data?.products ?? [],
    [availabilityQuery.data]
  );
  const warehouses = useMemo(
    () => availabilityQuery.data?.warehouses ?? [],
    [availabilityQuery.data]
  );
  const balances = useMemo(
    () => availabilityQuery.data?.items ?? [],
    [availabilityQuery.data]
  );

  const balanceMap = useMemo(() => {
    const map = new Map();
    for (const b of balances) {
      map.set(`${b.productId}:${b.warehouseId}`, b);
    }
    return map;
  }, [balances]);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(salesOrderSchema),
    defaultValues: {
      customerId: "",
      items: [{ ...DEFAULT_LINE }],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "items",
  });

  const watchedItems = useWatch({ control, name: "items" });

  useEffect(() => {
    if (open) {
      resetCreate();
      resetUpdate();
      if (order) {
        reset({
          customerId: order.customerId,
          items: order.items.map((item) => ({
            productId: item.productId,
            warehouseId: item.warehouseId,
            quantity: String(item.quantity),
            unitPrice: String(item.unitPrice),
          })),
        });
      } else {
        reset({
          customerId: "",
          items: [{ ...DEFAULT_LINE }],
        });
      }
    }
  }, [open, order, reset, resetCreate, resetUpdate]);

  const totals = calculateSalesOrderTotals(watchedItems ?? []);

  const onSubmit = async (values) => {
    try {
      const response = isEditing
        ? await updateMutation.mutateAsync({ id: order.id, payload: values })
        : await createMutation.mutateAsync(values);
      onOpenChange(false);
      onSuccess?.(response?.message || "Sales order saved.");
    } catch {
      // Surfaced via activeMutation.error
    }
  };

  const pending = isSubmitting || activeMutation.isPending;
  const serverError = activeMutation.error?.message;

  return (
    <Dialog open={open} onOpenChange={pending ? undefined : onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? `Edit Draft ${order.orderNumber}` : "New Sales Order"}
          </DialogTitle>
          <DialogDescription>
            {mode === "demo"
              ? "Demo Mode: orders are saved as DRAFT in-memory. Confirming reserves stock."
              : "Create a draft customer sales order with warehouse line allocation."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
          {serverError ? (
            <Alert variant="destructive">
              <AlertTitle>Unable to save sales order</AlertTitle>
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          ) : null}

          <FormField label="Customer" required error={errors.customerId?.message}>
            {({ id }) => (
              <Controller
                name="customerId"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={pending}
                  >
                    <SelectTrigger id={id}>
                      <SelectValue placeholder="Select active customer" />
                    </SelectTrigger>
                    <SelectContent>
                      {customers.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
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
              <div>
                <h3 className="text-sm font-medium text-foreground">Order Line Items</h3>
                <p className="text-xs text-muted-foreground">
                  One warehouse per line item (MVP scope). Availability is checked before confirmation.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() => append({ ...DEFAULT_LINE })}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add line</span>
              </Button>
            </div>

            {errors.items?.message ? (
              <p className="text-xs font-medium text-destructive">{errors.items.message}</p>
            ) : null}

            <div className="space-y-3">
              {fields.map((fieldItem, index) => {
                const current = watchedItems?.[index] ?? {};
                const bal =
                  current.productId && current.warehouseId
                    ? balanceMap.get(`${current.productId}:${current.warehouseId}`)
                    : null;
                const availableNum = Number(bal?.available ?? 0);
                const qtyNum = Number(current.quantity ?? 0);
                const exceedsAvailable =
                  Boolean(current.productId && current.warehouseId) &&
                  !Number.isNaN(qtyNum) &&
                  qtyNum > availableNum;
                const lineErrors = errors.items?.[index];

                return (
                  <div
                    key={fieldItem.id}
                    className="rounded-lg border border-border bg-muted/20 p-3 space-y-3"
                  >
                    <div className="grid gap-3 sm:grid-cols-12 items-start">
                      <div className="sm:col-span-4">
                        <FormField
                          label="Product"
                          required
                          error={lineErrors?.productId?.message}
                        >
                          {({ id }) => (
                            <Controller
                              name={`items.${index}.productId`}
                              control={control}
                              render={({ field }) => (
                                <Select
                                  value={field.value}
                                  onValueChange={field.onChange}
                                  disabled={pending}
                                >
                                  <SelectTrigger id={id}>
                                    <SelectValue placeholder="Select product" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {products.map((p) => (
                                      <SelectItem key={p.id} value={p.id}>
                                        {p.sku} — {p.name}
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
                          label="Warehouse"
                          required
                          error={lineErrors?.warehouseId?.message}
                        >
                          {({ id }) => (
                            <Controller
                              name={`items.${index}.warehouseId`}
                              control={control}
                              render={({ field }) => (
                                <Select
                                  value={field.value}
                                  onValueChange={field.onChange}
                                  disabled={pending}
                                >
                                  <SelectTrigger id={id}>
                                    <SelectValue placeholder="Warehouse" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {warehouses.map((w) => (
                                      <SelectItem key={w.id} value={w.id}>
                                        {w.code} — {w.name}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              )}
                            />
                          )}
                        </FormField>
                      </div>

                      <div className="sm:col-span-2">
                        <FormField
                          label="Qty"
                          required
                          error={lineErrors?.quantity?.message}
                        >
                          <Input
                            type="text"
                            inputMode="decimal"
                            disabled={pending}
                            className="tabular-nums"
                            {...register(`items.${index}.quantity`)}
                          />
                        </FormField>
                      </div>

                      <div className="sm:col-span-2">
                        <FormField
                          label="Unit Price ($)"
                          required
                          error={lineErrors?.unitPrice?.message}
                        >
                          <Input
                            type="text"
                            inputMode="decimal"
                            placeholder="0.00"
                            disabled={pending}
                            className="tabular-nums"
                            {...register(`items.${index}.unitPrice`)}
                          />
                        </FormField>
                      </div>

                      <div className="sm:col-span-1 flex sm:justify-end sm:pt-7">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={pending || fields.length <= 1}
                          aria-label={`Remove line ${index + 1}`}
                          onClick={() => remove(index)}
                        >
                          <Trash2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>

                    {current.productId && current.warehouseId ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-muted-foreground tabular-nums">
                          Stock: On-hand{" "}
                          <strong className="text-foreground">{bal?.onHand ?? "0.000"}</strong> ·
                          Reserved{" "}
                          <strong className="text-foreground">{bal?.reserved ?? "0.000"}</strong> ·
                          Available{" "}
                          <strong
                            className={
                              exceedsAvailable ? "text-destructive" : "text-foreground"
                            }
                          >
                            {bal?.available ?? "0.000"}
                          </strong>
                        </span>
                        {exceedsAvailable ? (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                            Exceeds available stock (draft allowed, confirmation will block)
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between rounded-lg border border-border bg-muted/30 px-4 py-3 text-sm">
            <span className="text-muted-foreground">
              Total Quantity:{" "}
              <strong className="tabular-nums text-foreground">{totals.totalQuantity}</strong>
            </span>
            <span className="text-muted-foreground">
              Order Total:{" "}
              <strong className="tabular-nums text-foreground">
                {formatUsd(totals.totalAmount)}
              </strong>
            </span>
          </div>

          <FormActions
            onCancel={() => onOpenChange(false)}
            submitLabel={isEditing ? "Save draft" : "Create draft order"}
            isSubmitting={pending}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { SalesOrderFormDialog };
