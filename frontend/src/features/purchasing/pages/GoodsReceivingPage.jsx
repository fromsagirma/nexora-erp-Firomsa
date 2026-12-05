import { useEffect, useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PackageCheck } from "lucide-react";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable } from "@/components/shared/DataTable";
import { FormField } from "@/components/shared/FormField";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { WorkflowModeBanner } from "@/features/inventory/components/WorkflowModeBanner";
import { useWorkflowWarehouses } from "@/features/inventory/inventory-workflow.queries";
import {
  useCreatePurchaseReceipt,
  usePurchaseOrders,
  usePurchaseReceipts,
} from "@/features/purchasing/purchasing.queries";
import {
  receivingSchema,
  validateReceivingQuantities,
} from "@/features/purchasing/schemas/receiving.schema";
import { Can } from "@/features/auth/components/Can";
import { PERMISSIONS } from "@/lib/permissions";
import { useUiStore } from "@/store/ui.store";

function GoodsReceivingPage() {
  const mode = useUiStore((state) => state.workflowMode);
  const setMode = useUiStore((state) => state.setWorkflowMode);
  const isDemo = mode === "demo";

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [reviewPayload, setReviewPayload] = useState(null);
  const [lineErrors, setLineErrors] = useState({});
  const [feedback, setFeedback] = useState(null);

  const ordersQuery = usePurchaseOrders(mode, { page: 1, limit: 50 });
  const warehousesQuery = useWorkflowWarehouses(mode);
  const receiptsQuery = usePurchaseReceipts(mode, { page, limit });
  const receiveMutation = useCreatePurchaseReceipt(mode);

  const receivableOrders = useMemo(
    () =>
      (ordersQuery.data?.items ?? []).filter(
        (o) => o.status === "ORDERED" || o.status === "PARTIALLY_RECEIVED"
      ),
    [ordersQuery.data]
  );
  const warehouses = useMemo(
    () => (warehousesQuery.data ?? []).filter((w) => w.isActive !== false),
    [warehousesQuery.data]
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(receivingSchema),
    defaultValues: {
      purchaseOrderId: "",
      warehouseId: "",
      notes: "",
      items: [],
    },
  });

  const selectedOrderId = useWatch({ control, name: "purchaseOrderId" });
  const selectedOrder = useMemo(
    () => receivableOrders.find((o) => o.id === selectedOrderId) ?? null,
    [receivableOrders, selectedOrderId]
  );

  useEffect(() => {
    if (selectedOrder) {
      setValue(
        "items",
        selectedOrder.items.map((item) => ({
          purchaseOrderItemId: item.id,
          quantityReceived: "",
        }))
      );
    } else {
      setValue("items", []);
    }
  }, [selectedOrder, setValue]);

  const handleReview = (values) => {
    setFeedback(null);
    setLineErrors({});
    if (!selectedOrder) return;

    const qtyErrors = validateReceivingQuantities(values.items, selectedOrder.items);
    if (qtyErrors) {
      setLineErrors(qtyErrors);
      return;
    }

    const warehouse = warehouses.find((w) => w.id === values.warehouseId);
    const totalToReceive = values.items.reduce(
      (sum, i) => sum + Number(i.quantityReceived || 0),
      0
    );

    const poRef =
      selectedOrder.orderNumber ||
      `PO-${selectedOrder.id.slice(0, 8).toUpperCase()}`;

    setReviewPayload({
      ...values,
      orderNumber: poRef,
      warehouseName: warehouse?.name ?? values.warehouseId,
      totalToReceive: totalToReceive.toFixed(3),
    });
  };

  const handleConfirmReceive = async () => {
    if (!reviewPayload) return;
    try {
      const response = await receiveMutation.mutateAsync({
        purchaseOrderId: reviewPayload.purchaseOrderId,
        warehouseId: reviewPayload.warehouseId,
        notes: reviewPayload.notes?.trim() || "",
        items: reviewPayload.items,
      });

      setReviewPayload(null);
      reset({
        purchaseOrderId: "",
        warehouseId: reviewPayload.warehouseId,
        notes: "",
        items: [],
      });
      setFeedback({
        variant: isDemo ? "info" : "success",
        title: isDemo ? "Simulated receipt recorded" : "Goods receipt recorded",
        message:
          response?.message ||
          (isDemo
            ? "Goods receipt simulated."
            : "Goods receipt recorded and stock balances updated."),
      });
    } catch (error) {
      setReviewPayload(null);
      setFeedback({
        variant: "destructive",
        title: "Receiving failed",
        message: error?.message || "Unable to record goods receipt.",
      });
    }
  };

  const receiptData = receiptsQuery.data;
  const receiptItems = receiptData?.items ?? [];

  const historyColumns = [
    {
      id: "receiptDate",
      header: "Receipt Date",
      cell: (row) => (
        <span className="text-xs text-muted-foreground tabular-nums">
          {row.receiptDate ? new Date(row.receiptDate).toLocaleString() : "—"}
        </span>
      ),
    },
    {
      id: "orderNumber",
      header: "Purchase Order",
      cell: (row) => (
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-medium text-foreground">
            {row.orderNumber ||
              (row.purchaseOrderId
                ? `PO-${row.purchaseOrderId.slice(0, 8).toUpperCase()}`
                : "—")}
          </span>
          {row.isSimulated ? (
            <Badge variant="outline" className="text-[10px]">
              Simulated
            </Badge>
          ) : null}
        </div>
      ),
    },
    {
      id: "warehouseName",
      header: "Warehouse",
      cell: (row) => (
        <span className="text-foreground">
          {row.warehouseName || row.warehouse?.name || "—"}
        </span>
      ),
    },
    {
      id: "totalQuantityReceived",
      header: "Qty Received",
      align: "right",
      cellClassName: "tabular-nums font-medium",
      cell: (row) => {
        if (row.totalQuantityReceived != null) {
          return row.totalQuantityReceived;
        }
        const sum = (row.items ?? []).reduce(
          (acc, item) => acc + Number(item.quantityReceived || 0),
          0
        );
        return sum.toFixed(3);
      },
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => (
        <StatusBadge
          status={row.status === "COMPLETED" ? "success" : "destructive"}
          label={row.status}
        />
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Goods Receiving"
        description="Receive ordered goods into active warehouses against open purchase orders."
      />

      <WorkflowModeBanner
        mode={mode}
        onModeChange={(nextMode) => {
          setMode(nextMode);
          setFeedback(null);
          setReviewPayload(null);
        }}
      />

      <>
          {feedback ? (
            <Alert variant={feedback.variant}>
              <AlertTitle>{feedback.title}</AlertTitle>
              <AlertDescription>{feedback.message}</AlertDescription>
            </Alert>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <PackageCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Receive Against Purchase Order</span>
              </CardTitle>
              <CardDescription>
                Partial receiving is supported; quantities cannot exceed the remaining open balance.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit(handleReview)} noValidate className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    label="Purchase Order"
                    required
                    error={errors.purchaseOrderId?.message}
                  >
                    {({ id, "aria-invalid": ariaInvalid, "aria-describedby": ariaDescribedBy }) => (
                      <Controller
                        name="purchaseOrderId"
                        control={control}
                        render={({ field }) => (
                          <Select
                            value={field.value}
                            onValueChange={(val) => {
                              setLineErrors({});
                              field.onChange(val);
                            }}
                          >
                            <SelectTrigger
                              id={id}
                              aria-invalid={ariaInvalid}
                              aria-describedby={ariaDescribedBy}
                            >
                              <SelectValue
                                placeholder={
                                  ordersQuery.isPending
                                    ? "Loading eligible purchase orders..."
                                    : "Select open purchase order"
                                }
                              />
                            </SelectTrigger>
                            <SelectContent>
                              {ordersQuery.isPending ? (
                                <div className="px-3 py-2 text-xs text-muted-foreground">
                                  Loading eligible purchase orders...
                                </div>
                              ) : ordersQuery.isError ? (
                                <div className="space-y-1.5 px-3 py-2 text-xs text-destructive">
                                  <p>Could not load purchase orders.</p>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => ordersQuery.refetch()}
                                  >
                                    Retry
                                  </Button>
                                </div>
                              ) : receivableOrders.length === 0 ? (
                                <div className="px-3 py-2 text-xs text-muted-foreground">
                                  No purchase orders are currently available for receiving.
                                </div>
                              ) : (
                                receivableOrders.map((po) => {
                                  const poCode =
                                    po.orderNumber ||
                                    `PO-${po.id.slice(0, 8).toUpperCase()}`;
                                  const supplierLabel =
                                    po.supplierName ||
                                    po.supplier?.name ||
                                    "Unknown Supplier";
                                  return (
                                    <SelectItem key={po.id} value={po.id}>
                                      {poCode} — {supplierLabel} — {po.status}
                                    </SelectItem>
                                  );
                                })
                              )}
                            </SelectContent>
                          </Select>
                        )}
                      />
                    )}
                  </FormField>

                  <FormField
                    label="Destination Warehouse"
                    required
                    error={errors.warehouseId?.message}
                  >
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
                              <SelectValue
                                placeholder={
                                  warehousesQuery.isPending
                                    ? "Loading active warehouses..."
                                    : "Select destination warehouse"
                                }
                              />
                            </SelectTrigger>
                            <SelectContent>
                              {warehousesQuery.isPending ? (
                                <div className="px-3 py-2 text-xs text-muted-foreground">
                                  Loading active warehouses...
                                </div>
                              ) : warehousesQuery.isError ? (
                                <div className="space-y-1.5 px-3 py-2 text-xs text-destructive">
                                  <p>Could not load warehouses.</p>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => warehousesQuery.refetch()}
                                  >
                                    Retry
                                  </Button>
                                </div>
                              ) : warehouses.length === 0 ? (
                                <div className="px-3 py-2 text-xs text-muted-foreground">
                                  No active warehouses are available. Create or activate a warehouse first.
                                </div>
                              ) : (
                                warehouses.map((w) => (
                                  <SelectItem key={w.id} value={w.id}>
                                    {w.location ? `${w.name} (${w.location})` : w.name}
                                  </SelectItem>
                                ))
                              )}
                            </SelectContent>
                          </Select>
                        )}
                      />
                    )}
                  </FormField>
                </div>

                {selectedOrder ? (
                  <div className="space-y-3">
                    <div className="rounded-md border border-border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Product</TableHead>
                            <TableHead className="text-right">Ordered</TableHead>
                            <TableHead className="text-right">Previously Received</TableHead>
                            <TableHead className="text-right">Remaining</TableHead>
                            <TableHead className="w-40 text-right">Receive Qty</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {selectedOrder.items.map((item, idx) => {
                            const productName =
                              item.product?.name || item.productName || "—";
                            const productSku =
                              item.product?.sku || item.productSku || "—";
                            const productUnit =
                              item.product?.unit || item.unit || "unit";
                            const ordered = Number(item.quantityOrdered);
                            const prevReceived = Number(item.quantityReceived || 0);
                            const remaining = Math.max(0, ordered - prevReceived);
                            return (
                              <TableRow key={item.id}>
                                <TableCell>
                                  <p className="font-medium text-foreground">{productName}</p>
                                  <p className="font-mono text-xs text-muted-foreground">
                                    {productSku} &middot; {productUnit}
                                  </p>
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {ordered.toFixed(3)}
                                </TableCell>
                                <TableCell className="text-right tabular-nums text-muted-foreground">
                                  {prevReceived.toFixed(3)}
                                </TableCell>
                                <TableCell className="text-right font-medium tabular-nums">
                                  {remaining.toFixed(3)}
                                </TableCell>
                                <TableCell className="text-right">
                                  <Input
                                    inputMode="decimal"
                                    placeholder="0.000"
                                    disabled={remaining <= 0}
                                    aria-label={`Receive quantity for ${productName}`}
                                    aria-invalid={Boolean(lineErrors[idx])}
                                    {...register(`items.${idx}.quantityReceived`)}
                                  />
                                  {lineErrors[idx] ? (
                                    <p role="alert" className="mt-1 text-xs text-destructive">
                                      {lineErrors[idx]}
                                    </p>
                                  ) : null}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>

                    {errors.items?.message ? (
                      <p role="alert" className="text-xs font-medium text-destructive">
                        {errors.items.message}
                      </p>
                    ) : null}

                    <FormField label="Receiving Notes" error={errors.notes?.message}>
                      <Input
                        placeholder="Optional delivery or inspection notes"
                        {...register("notes")}
                      />
                    </FormField>

                    <div className="flex justify-end">
                      <Can permission={PERMISSIONS.PURCHASING_RECEIPTS_CREATE}>
                        <Button
                          type="submit"
                          disabled={
                            receiveMutation.isPending ||
                            selectedOrder.items.every(
                              (item) =>
                                Number(item.quantityOrdered) -
                                  Number(item.quantityReceived || 0) <=
                                0
                            )
                          }
                        >
                          Review Receipt
                        </Button>
                      </Can>
                    </div>
                  </div>
                ) : null}
              </form>
            </CardContent>
          </Card>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              Receiving History
            </h2>
            <DataTable
              columns={historyColumns}
              data={receiptItems}
              isLoading={receiptsQuery.isPending}
              emptyTitle="No goods receipts recorded"
              emptyDescription="Recorded goods receipts will appear here."
              pagination={{
                page: receiptData?.page ?? page,
                pageSize: receiptData?.limit ?? limit,
                totalItems: receiptData?.total ?? 0,
                totalPages: receiptData?.pages ?? 1,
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
            title={isDemo ? "Confirm Simulated Goods Receipt" : "Confirm Goods Receipt"}
            description={
              reviewPayload
                ? isDemo
                  ? `Simulate receiving ${reviewPayload.totalToReceive} total unit(s) for ${reviewPayload.orderNumber} into "${reviewPayload.warehouseName}"? (Demo Mode: actual warehouse inventory will not change.)`
                  : `Receive ${reviewPayload.totalToReceive} total unit(s) for ${reviewPayload.orderNumber} into "${reviewPayload.warehouseName}"?`
                : ""
            }
            confirmLabel={isDemo ? "Simulate Receipt" : "Confirm Receipt"}
            variant="default"
            isConfirming={receiveMutation.isPending}
            onConfirm={handleConfirmReceive}
          />
        </>
    </div>
  );
}

export { GoodsReceivingPage };
