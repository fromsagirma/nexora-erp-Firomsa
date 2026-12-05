import { useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Lock, SlidersHorizontal } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable } from "@/components/shared/DataTable";
import { EmptyState } from "@/components/shared/EmptyState";
import { FormField } from "@/components/shared/FormField";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { WorkflowModeBanner } from "@/features/inventory/components/WorkflowModeBanner";
import {
  useAdjustmentHistory,
  useAdjustmentRequests,
  useApproveAdjustmentRequest,
  useCreateAdjustment,
  useCreateAdjustmentRequest,
  useRejectAdjustmentRequest,
  useWorkflowBalances,
  useWorkflowProducts,
  useWorkflowWarehouses,
} from "@/features/inventory/inventory-workflow.queries";
import {
  adjustmentSchema,
  validateAdjustmentBalance,
} from "@/features/inventory/schemas/adjustment.schema";
import { useAuthStore } from "@/features/auth/auth.store";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { useUiStore } from "@/store/ui.store";

function formatDateTime(iso) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function InventoryAdjustmentsPage() {
  const user = useAuthStore((state) => state.user);
  const mode = useUiStore((state) => state.workflowMode);
  const setMode = useUiStore((state) => state.setWorkflowMode);
  const isDemo = mode === "demo";
  const canAccess = isDemo || hasPermission(user, PERMISSIONS.INVENTORY_ADJUSTMENTS_VIEW);
  const canSubmitRequest = isDemo || hasPermission(user, PERMISSIONS.INVENTORY_ADJUSTMENTS_CREATE);
  const canDirectAdjust = isDemo || hasPermission(user, PERMISSIONS.INVENTORY_ADJUSTMENTS_DIRECT);
  const canApprove = !isDemo && hasPermission(user, PERMISSIONS.INVENTORY_ADJUSTMENTS_APPROVE);

  const [typeFilter, setTypeFilter] = useState("ADJUSTMENT_IN");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [requestPage, setRequestPage] = useState(1);
  const [reviewPayload, setReviewPayload] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const productsQuery = useWorkflowProducts(mode, { enabled: canAccess });
  const warehousesQuery = useWorkflowWarehouses(mode, { enabled: canAccess });
  const balancesQuery = useWorkflowBalances(mode, {}, { enabled: canAccess });
  const historyQuery = useAdjustmentHistory(
    mode,
    { page, limit, ...(isDemo ? {} : { type: typeFilter }) },
    { enabled: canAccess }
  );
  const requestsQuery = useAdjustmentRequests(
    { page: requestPage, limit: 10 },
    { enabled: canAccess && !isDemo }
  );

  const createMutation = useCreateAdjustment(mode);
  const createRequestMutation = useCreateAdjustmentRequest();
  const approveMutation = useApproveAdjustmentRequest();
  const rejectMutation = useRejectAdjustmentRequest();

  const products = productsQuery.data ?? [];
  const warehouses = warehousesQuery.data ?? [];
  const balances = balancesQuery.data;

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(adjustmentSchema),
    defaultValues: {
      productId: "",
      warehouseId: "",
      type: "ADJUSTMENT_IN",
      quantity: "",
      notes: "",
    },
  });

  const selectedProductId = useWatch({ control, name: "productId" });
  const selectedWarehouseId = useWatch({ control, name: "warehouseId" });
  const selectedType = useWatch({ control, name: "type" });

  const currentBalance = useMemo(() => {
    if (!selectedProductId || !selectedWarehouseId) return null;
    return (
      (balances ?? []).find(
        (b) =>
          b.productId === selectedProductId &&
          b.warehouseId === selectedWarehouseId
      ) || {
        onHand: "0.000",
        reserved: "0.000",
        available: "0.000",
      }
    );
  }, [balances, selectedProductId, selectedWarehouseId]);

  const handleReview = (values) => {
    setFeedback(null);
    const availableStr = currentBalance?.available ?? "0.000";
    const balanceError = validateAdjustmentBalance(
      values.type,
      values.quantity,
      availableStr
    );

    if (balanceError) {
      setError("quantity", { type: "validate", message: balanceError });
      return;
    }

    const product = products.find((p) => p.id === values.productId);
    const warehouse = warehouses.find((w) => w.id === values.warehouseId);

    setReviewPayload({
      ...values,
      productLabel: product ? `${product.name} (${product.sku})` : values.productId,
      warehouseLabel: warehouse?.name ?? values.warehouseId,
      currentAvailable: availableStr,
      idempotencyKey: crypto.randomUUID(),
    });
  };

  const handleConfirmSubmit = async () => {
    if (!reviewPayload) return;
    try {
      const response = await createMutation.mutateAsync({
        productId: reviewPayload.productId,
        warehouseId: reviewPayload.warehouseId,
        type: reviewPayload.type,
        quantity: reviewPayload.quantity.trim(),
        notes: reviewPayload.notes.trim(),
        idempotencyKey: reviewPayload.idempotencyKey,
      });

      setReviewPayload(null);
      reset({
        productId: reviewPayload.productId,
        warehouseId: reviewPayload.warehouseId,
        type: reviewPayload.type,
        quantity: "",
        notes: "",
      });
      setFeedback({
        variant: isDemo ? "info" : "success",
        title: isDemo ? "Simulated adjustment recorded" : "Adjustment recorded",
        message:
          response?.message ||
          "Stock adjustment recorded successfully.",
      });
    } catch (error) {
      setReviewPayload(null);
      setFeedback({
        variant: "destructive",
        title: "Adjustment failed",
        message: error?.message || "Unable to record stock adjustment.",
      });
    }
  };

  const historyData = historyQuery.data;
  const historyItems = historyData?.items ?? [];

  const columns = [
    {
      id: "createdAt",
      header: "Timestamp",
      cell: (row) => (
        <span className="text-xs text-muted-foreground tabular-nums">
          {formatDateTime(row.createdAt)}
        </span>
      ),
    },
    {
      id: "type",
      header: "Type",
      cell: (row) => (
        <div className="flex items-center gap-1.5">
          <StatusBadge
            variant={row.type === "ADJUSTMENT_IN" ? "success" : "warning"}
            label={row.type === "ADJUSTMENT_IN" ? "Increase" : "Decrease"}
          />
          {row.isSimulated ? (
            <Badge variant="outline" className="text-[10px]">
              Simulated
            </Badge>
          ) : null}
        </div>
      ),
    },
    {
      id: "product",
      header: "Product",
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-foreground">{row.productName || "—"}</p>
          <p className="font-mono text-xs text-muted-foreground">{row.productSku || "—"}</p>
        </div>
      ),
    },
    {
      id: "warehouseName",
      header: "Warehouse",
      accessorKey: "warehouseName",
    },
    {
      id: "quantity",
      header: "Quantity",
      align: "right",
      cellClassName: "tabular-nums font-medium",
      accessorKey: "quantity",
    },
    {
      id: "notes",
      header: "Reason",
      cell: (row) => (
        <span className="text-muted-foreground">{row.notes || "—"}</span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Adjustments"
        description="Record authorized inventory count increases or decreases with audit reasons."
        actions={
          <StatusBadge
            variant={isDemo ? "warning" : "info"}
            label={isDemo ? "Demo Mode" : "Live API"}
          />
        }
      />

      <WorkflowModeBanner
        mode={mode}
        onModeChange={(nextMode) => {
          setMode(nextMode);
          setFeedback(null);
          setReviewPayload(null);
          reset({
            productId: "",
            warehouseId: "",
            type: "ADJUSTMENT_IN",
            quantity: "",
            notes: "",
          });
        }}
      />

      {!canAccess ? (
        <EmptyState
          icon={Lock}
          title="Stock adjustments restricted"
          description="Stock adjustments require Admin, Manager, or Warehouse role permissions. You can switch to Demo Mode above to preview the UI."
        />
      ) : (
        <>
          {feedback ? (
            <Alert variant={feedback.variant}>
              <AlertTitle>{feedback.title}</AlertTitle>
              <AlertDescription>{feedback.message}</AlertDescription>
            </Alert>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>New Stock Adjustment</span>
                </CardTitle>
                <CardDescription>
                  Decreases cannot reduce on-hand stock below reserved quantity.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleSubmit(handleReview)}
                  noValidate
                  className="space-y-4"
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label="Product" required error={errors.productId?.message}>
                      {({ id, "aria-invalid": ariaInvalid, "aria-describedby": ariaDescribedBy }) => (
                        <Controller
                          name="productId"
                          control={control}
                          render={({ field }) => (
                            <Select value={field.value} onValueChange={field.onChange}>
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

                    <FormField label="Warehouse" required error={errors.warehouseId?.message}>
                      {({ id, "aria-invalid": ariaInvalid, "aria-describedby": ariaDescribedBy }) => (
                        <Controller
                          name="warehouseId"
                          control={control}
                          render={({ field }) => (
                            <Select value={field.value} onValueChange={field.onChange}>
                              <SelectTrigger
                                id={id}
                                aria-invalid={ariaInvalid}
                                aria-describedby={ariaDescribedBy}
                              >
                                <SelectValue placeholder="Select warehouse" />
                              </SelectTrigger>
                              <SelectContent>
                                {warehouses.map((w) => (
                                  <SelectItem key={w.id} value={w.id}>
                                    {w.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                      )}
                    </FormField>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label="Adjustment Type" required error={errors.type?.message}>
                      {({ id }) => (
                        <Controller
                          name="type"
                          control={control}
                          render={({ field }) => (
                            <Select value={field.value} onValueChange={field.onChange}>
                              <SelectTrigger id={id}>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="ADJUSTMENT_IN">
                                  Increase (ADJUSTMENT_IN)
                                </SelectItem>
                                <SelectItem value="ADJUSTMENT_OUT">
                                  Decrease (ADJUSTMENT_OUT)
                                </SelectItem>
                              </SelectContent>
                            </Select>
                          )}
                        />
                      )}
                    </FormField>

                    <FormField
                      label="Quantity"
                      required
                      description="Positive decimal (up to 3 decimal places)."
                      error={errors.quantity?.message}
                    >
                      <Input
                        inputMode="decimal"
                        placeholder="e.g. 5.000"
                        {...register("quantity")}
                      />
                    </FormField>
                  </div>

                  <FormField
                    label="Reason / Audit Notes"
                    required
                    description="Explain why this adjustment is being recorded (max 500 chars)."
                    error={errors.notes?.message}
                  >
                    <Input
                      placeholder="e.g. Physical cycle count reconciliation"
                      {...register("notes")}
                    />
                  </FormField>

                  <div className="flex flex-wrap justify-end gap-2 pt-2">
                    {!isDemo && canSubmitRequest ? (
                      <Button
                        type="button"
                        variant={canDirectAdjust ? "outline" : "default"}
                        disabled={createRequestMutation.isPending || createMutation.isPending}
                        onClick={handleSubmit(async (values) => {
                          setFeedback(null);
                          try {
                            await createRequestMutation.mutateAsync({
                              productId: values.productId,
                              warehouseId: values.warehouseId,
                              type: values.type,
                              quantity: values.quantity.trim(),
                              notes: values.notes.trim(),
                            });
                            reset({
                              productId: values.productId,
                              warehouseId: values.warehouseId,
                              type: values.type,
                              quantity: "",
                              notes: "",
                            });
                            setFeedback({
                              variant: "info",
                              title: "Submitted for approval",
                              message: "Stock adjustment request is now PENDING manager approval.",
                            });
                          } catch (err) {
                            setFeedback({
                              variant: "destructive",
                              title: "Request failed",
                              message: err?.message || "Unable to submit adjustment request.",
                            });
                          }
                        })}
                      >
                        Submit for Approval
                      </Button>
                    ) : null}
                    {canDirectAdjust ? (
                      <Button type="submit" disabled={createMutation.isPending}>
                        Review Adjustment
                      </Button>
                    ) : null}
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Current Balance Context</CardTitle>
                <CardDescription>
                  Live stock position for the selected SKU and warehouse.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!currentBalance ? (
                  <p className="text-sm text-muted-foreground">
                    Select both a product and a warehouse to inspect current on-hand, reserved, and available quantities.
                  </p>
                ) : (
                  <dl className="space-y-3 text-sm">
                    <div className="flex items-center justify-between rounded-md border border-border bg-surface-soft px-3 py-2">
                      <dt className="text-muted-foreground">On Hand</dt>
                      <dd className="font-semibold tabular-nums text-foreground">
                        {currentBalance.onHand}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between rounded-md border border-border bg-surface-soft px-3 py-2">
                      <dt className="text-muted-foreground">Reserved</dt>
                      <dd className="font-semibold tabular-nums text-foreground">
                        {currentBalance.reserved}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between rounded-md border border-primary/30 bg-primary/10 px-3 py-2">
                      <dt className="font-medium text-foreground">Available</dt>
                      <dd className="font-semibold tabular-nums text-primary">
                        {currentBalance.available}
                      </dd>
                    </div>
                    {selectedType === "ADJUSTMENT_OUT" ? (
                      <p className="text-xs text-muted-foreground">
                        Maximum allowed decrease: <span className="font-medium tabular-nums">{currentBalance.available}</span>.
                      </p>
                    ) : null}
                  </dl>
                )}
              </CardContent>
            </Card>
          </div>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                Adjustment History
              </h2>
              {!isDemo ? (
                <Select
                  value={typeFilter}
                  onValueChange={(val) => {
                    setTypeFilter(val);
                    setPage(1);
                  }}
                >
                  <SelectTrigger aria-label="Filter adjustment type" className="w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ADJUSTMENT_IN">Increases (ADJUSTMENT_IN)</SelectItem>
                    <SelectItem value="ADJUSTMENT_OUT">Decreases (ADJUSTMENT_OUT)</SelectItem>
                  </SelectContent>
                </Select>
              ) : null}
            </div>

            <DataTable
              columns={columns}
              data={historyItems}
              isLoading={historyQuery.isPending}
              error={historyQuery.isError ? historyQuery.error?.message : null}
              onRetry={historyQuery.refetch}
              emptyTitle="No adjustments recorded"
              emptyDescription="Recorded stock adjustments will appear here."
              pagination={{
                page: historyData?.page ?? page,
                pageSize: historyData?.limit ?? limit,
                totalItems: historyData?.total ?? 0,
                totalPages: historyData?.pages ?? 1,
                pageSizeOptions: [10, 25, 50],
                onPageChange: setPage,
                onPageSizeChange: (nextLimit) => {
                  setLimit(nextLimit);
                  setPage(1);
                },
              }}
            />
          </section>

          {!isDemo ? (
            <section className="space-y-3">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                Adjustment Approval Queue
              </h2>
              <DataTable
                columns={[
                  {
                    key: "product",
                    header: "Product",
                    cell: (row) => (
                      <div>
                        <p className="font-medium text-foreground">{row.product?.name ?? "—"}</p>
                        <p className="text-xs text-muted-foreground">{row.product?.sku ?? ""}</p>
                      </div>
                    ),
                  },
                  {
                    key: "warehouse",
                    header: "Warehouse",
                    cell: (row) => row.warehouse?.name ?? "—",
                  },
                  {
                    key: "type",
                    header: "Type / Qty",
                    cell: (row) => (
                      <div className="flex items-center gap-2">
                        <Badge variant={row.type === "ADJUSTMENT_IN" ? "success" : "destructive"}>
                          {row.type}
                        </Badge>
                        <span className="tabular-nums font-medium">{row.quantity}</span>
                      </div>
                    ),
                  },
                  {
                    key: "reason",
                    header: "Reason",
                    cell: (row) => row.reason || "—",
                  },
                  {
                    key: "status",
                    header: "Status",
                    cell: (row) => (
                      <StatusBadge
                        variant={
                          row.status === "APPROVED"
                            ? "success"
                            : row.status === "REJECTED"
                              ? "destructive"
                              : "warning"
                        }
                        label={row.status}
                      />
                    ),
                  },
                  {
                    key: "actions",
                    header: "Actions",
                    cell: (row) =>
                      row.status === "PENDING" && canApprove ? (
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            disabled={approveMutation.isPending || rejectMutation.isPending}
                            onClick={async () => {
                              try {
                                await approveMutation.mutateAsync(row.id);
                                setFeedback({
                                  variant: "success",
                                  title: "Adjustment approved",
                                  message: "Stock balance updated and movement recorded.",
                                });
                              } catch (err) {
                                setFeedback({
                                  variant: "destructive",
                                  title: "Approval failed",
                                  message: err?.message || "Unable to approve adjustment.",
                                });
                              }
                            }}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={approveMutation.isPending || rejectMutation.isPending}
                            onClick={async () => {
                              try {
                                await rejectMutation.mutateAsync(row.id);
                                setFeedback({
                                  variant: "info",
                                  title: "Adjustment rejected",
                                  message: "Adjustment request marked as REJECTED.",
                                });
                              } catch (err) {
                                setFeedback({
                                  variant: "destructive",
                                  title: "Rejection failed",
                                  message: err?.message || "Unable to reject adjustment.",
                                });
                              }
                            }}
                          >
                            Reject
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          {row.approvedBy?.fullName || "—"}
                        </span>
                      ),
                  },
                ]}
                data={requestsQuery.data?.items ?? []}
                isLoading={requestsQuery.isPending}
                error={requestsQuery.isError ? requestsQuery.error?.message : null}
                onRetry={requestsQuery.refetch}
                emptyTitle="No approval requests"
                emptyDescription="Submitted adjustment requests awaiting or completing approval will appear here."
                pagination={{
                  page: requestsQuery.data?.page ?? requestPage,
                  pageSize: requestsQuery.data?.limit ?? 10,
                  totalItems: requestsQuery.data?.total ?? 0,
                  totalPages: requestsQuery.data?.pages ?? 1,
                  onPageChange: setRequestPage,
                }}
              />
            </section>
          ) : null}

          <ConfirmDialog
            open={Boolean(reviewPayload)}
            onOpenChange={(open) => {
              if (!open) setReviewPayload(null);
            }}
            title={
              isDemo
                ? "Confirm Simulated Stock Adjustment"
                : "Confirm Stock Adjustment"
            }
            description={
              reviewPayload
                ? `${reviewPayload.type === "ADJUSTMENT_IN" ? "Increase" : "Decrease"} "${reviewPayload.productLabel}" at "${reviewPayload.warehouseLabel}" by ${reviewPayload.quantity} (Current available: ${reviewPayload.currentAvailable}). Reason: "${reviewPayload.notes}".`
                : ""
            }
            confirmLabel={isDemo ? "Simulate Adjustment" : "Confirm & Submit"}
            variant={reviewPayload?.type === "ADJUSTMENT_OUT" ? "destructive" : "default"}
            isConfirming={createMutation.isPending}
            onConfirm={handleConfirmSubmit}
          />
        </>
      )}
    </div>
  );
}

export { InventoryAdjustmentsPage };
