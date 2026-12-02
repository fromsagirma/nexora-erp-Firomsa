import { useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Lock, Truck } from "lucide-react";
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
  useCreateTransfer,
  useTransferHistory,
  useWorkflowBalances,
  useWorkflowProducts,
  useWorkflowWarehouses,
} from "@/features/inventory/inventory-workflow.queries";
import {
  transferSchema,
  validateTransferBalance,
} from "@/features/inventory/schemas/transfer.schema";
import { useAuthStore } from "@/features/auth/auth.store";
import { hasRole } from "@/lib/permissions";
import { useUiStore } from "@/store/ui.store";

const ALLOWED_ROLES = ["Admin", "Manager", "Warehouse"];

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

function InventoryTransfersPage() {
  const user = useAuthStore((state) => state.user);
  const mode = useUiStore((state) => state.workflowMode);
  const setMode = useUiStore((state) => state.setWorkflowMode);
  const isDemo = mode === "demo";
  const canAccess = isDemo || hasRole(user, ALLOWED_ROLES);

  const [directionFilter, setDirectionFilter] = useState("TRANSFER_OUT");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [reviewPayload, setReviewPayload] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const productsQuery = useWorkflowProducts(mode, { enabled: canAccess });
  const warehousesQuery = useWorkflowWarehouses(mode, { enabled: canAccess });
  const balancesQuery = useWorkflowBalances(mode, {}, { enabled: canAccess });
  const historyQuery = useTransferHistory(
    mode,
    { page, limit, ...(isDemo ? {} : { type: directionFilter }) },
    { enabled: canAccess }
  );

  const createMutation = useCreateTransfer(mode);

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
    resolver: zodResolver(transferSchema),
    defaultValues: {
      productId: "",
      fromWarehouseId: "",
      toWarehouseId: "",
      quantity: "",
      notes: "",
    },
  });

  const selectedProductId = useWatch({ control, name: "productId" });
  const selectedFromId = useWatch({ control, name: "fromWarehouseId" });

  const sourceBalance = useMemo(() => {
    if (!selectedProductId || !selectedFromId) return null;
    return (
      (balances ?? []).find(
        (b) =>
          b.productId === selectedProductId && b.warehouseId === selectedFromId
      ) || {
        onHand: "0.000",
        reserved: "0.000",
        available: "0.000",
      }
    );
  }, [balances, selectedProductId, selectedFromId]);

  const handleReview = (values) => {
    setFeedback(null);
    const availableStr = sourceBalance?.available ?? "0.000";
    const balanceError = validateTransferBalance(values.quantity, availableStr);

    if (balanceError) {
      setError("quantity", { type: "validate", message: balanceError });
      return;
    }

    const product = products.find((p) => p.id === values.productId);
    const fromWh = warehouses.find((w) => w.id === values.fromWarehouseId);
    const toWh = warehouses.find((w) => w.id === values.toWarehouseId);

    setReviewPayload({
      ...values,
      productLabel: product ? `${product.name} (${product.sku})` : values.productId,
      fromLabel: fromWh?.name ?? values.fromWarehouseId,
      toLabel: toWh?.name ?? values.toWarehouseId,
      sourceAvailable: availableStr,
      idempotencyKey: crypto.randomUUID(),
    });
  };

  const handleConfirmSubmit = async () => {
    if (!reviewPayload) return;
    try {
      const response = await createMutation.mutateAsync({
        productId: reviewPayload.productId,
        fromWarehouseId: reviewPayload.fromWarehouseId,
        toWarehouseId: reviewPayload.toWarehouseId,
        quantity: reviewPayload.quantity.trim(),
        notes: reviewPayload.notes?.trim() || "",
        idempotencyKey: reviewPayload.idempotencyKey,
      });

      setReviewPayload(null);
      reset({
        productId: reviewPayload.productId,
        fromWarehouseId: reviewPayload.fromWarehouseId,
        toWarehouseId: reviewPayload.toWarehouseId,
        quantity: "",
        notes: "",
      });
      setFeedback({
        variant: isDemo ? "info" : "success",
        title: isDemo ? "Simulated transfer recorded" : "Transfer executed",
        message:
          response?.message || "Inter-warehouse stock transfer executed successfully.",
      });
    } catch (error) {
      setReviewPayload(null);
      setFeedback({
        variant: "destructive",
        title: "Transfer failed",
        message: error?.message || "Unable to execute stock transfer.",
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
      id: "status",
      header: "Direction / Status",
      cell: (row) => (
        <div className="flex items-center gap-1.5">
          <StatusBadge
            variant={row.type === "TRANSFER_IN" ? "info" : "warning"}
            label={row.type === "TRANSFER_IN" ? "Inbound" : "Outbound"}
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
      header: "Notes",
      cell: (row) => (
        <span className="text-muted-foreground">{row.notes || "—"}</span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Transfers"
        description="Move available inventory between active warehouses."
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
            fromWarehouseId: "",
            toWarehouseId: "",
            quantity: "",
            notes: "",
          });
        }}
      />

      {!canAccess ? (
        <EmptyState
          icon={Lock}
          title="Stock transfers restricted"
          description="Stock transfers require Admin, Manager, or Warehouse role permissions. You can switch to Demo Mode above to preview the UI."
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
                  <Truck className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>New Warehouse Transfer</span>
                </CardTitle>
                <CardDescription>
                  Source and destination warehouses must differ; transfer quantity cannot exceed available source stock.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleSubmit(handleReview)}
                  noValidate
                  className="space-y-4"
                >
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

                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField
                      label="Source Warehouse"
                      required
                      error={errors.fromWarehouseId?.message}
                    >
                      {({ id, "aria-invalid": ariaInvalid, "aria-describedby": ariaDescribedBy }) => (
                        <Controller
                          name="fromWarehouseId"
                          control={control}
                          render={({ field }) => (
                            <Select value={field.value} onValueChange={field.onChange}>
                              <SelectTrigger
                                id={id}
                                aria-invalid={ariaInvalid}
                                aria-describedby={ariaDescribedBy}
                              >
                                <SelectValue placeholder="Select source" />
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

                    <FormField
                      label="Destination Warehouse"
                      required
                      error={errors.toWarehouseId?.message}
                    >
                      {({ id, "aria-invalid": ariaInvalid, "aria-describedby": ariaDescribedBy }) => (
                        <Controller
                          name="toWarehouseId"
                          control={control}
                          render={({ field }) => (
                            <Select value={field.value} onValueChange={field.onChange}>
                              <SelectTrigger
                                id={id}
                                aria-invalid={ariaInvalid}
                                aria-describedby={ariaDescribedBy}
                              >
                                <SelectValue placeholder="Select destination" />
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

                    <FormField
                      label="Notes"
                      description="Optional transfer reference (max 500 chars)."
                      error={errors.notes?.message}
                    >
                      <Input
                        placeholder="e.g. Regional replenishment"
                        {...register("notes")}
                      />
                    </FormField>
                  </div>

                  <div className="flex justify-end pt-2">
                    <Button type="submit" disabled={createMutation.isPending}>
                      Review Transfer
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Source Warehouse Stock</CardTitle>
                <CardDescription>
                  Available balance at the selected source warehouse.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!sourceBalance ? (
                  <p className="text-sm text-muted-foreground">
                    Select a product and a source warehouse to view available stock.
                  </p>
                ) : (
                  <dl className="space-y-3 text-sm">
                    <div className="flex items-center justify-between rounded-md border border-border bg-surface-soft px-3 py-2">
                      <dt className="text-muted-foreground">On Hand</dt>
                      <dd className="font-semibold tabular-nums text-foreground">
                        {sourceBalance.onHand}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between rounded-md border border-border bg-surface-soft px-3 py-2">
                      <dt className="text-muted-foreground">Reserved</dt>
                      <dd className="font-semibold tabular-nums text-foreground">
                        {sourceBalance.reserved}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between rounded-md border border-primary/30 bg-primary/10 px-3 py-2">
                      <dt className="font-medium text-foreground">Available to Transfer</dt>
                      <dd className="font-semibold tabular-nums text-primary">
                        {sourceBalance.available}
                      </dd>
                    </div>
                  </dl>
                )}
              </CardContent>
            </Card>
          </div>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                Transfer History
              </h2>
              {!isDemo ? (
                <Select
                  value={directionFilter}
                  onValueChange={(val) => {
                    setDirectionFilter(val);
                    setPage(1);
                  }}
                >
                  <SelectTrigger aria-label="Filter transfer direction" className="w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TRANSFER_OUT">Outbound (TRANSFER_OUT)</SelectItem>
                    <SelectItem value="TRANSFER_IN">Inbound (TRANSFER_IN)</SelectItem>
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
              emptyTitle="No transfers recorded"
              emptyDescription="Executed warehouse transfers will appear here."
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

          <ConfirmDialog
            open={Boolean(reviewPayload)}
            onOpenChange={(open) => {
              if (!open) setReviewPayload(null);
            }}
            title={
              isDemo
                ? "Confirm Simulated Stock Transfer"
                : "Confirm Stock Transfer"
            }
            description={
              reviewPayload
                ? `Transfer ${reviewPayload.quantity} of "${reviewPayload.productLabel}" from "${reviewPayload.fromLabel}" to "${reviewPayload.toLabel}" (Source available: ${reviewPayload.sourceAvailable}).`
                : ""
            }
            confirmLabel={isDemo ? "Simulate Transfer" : "Confirm & Transfer"}
            variant="default"
            isConfirming={createMutation.isPending}
            onConfirm={handleConfirmSubmit}
          />
        </>
      )}
    </div>
  );
}

export { InventoryTransfersPage };
