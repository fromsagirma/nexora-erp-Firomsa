import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function FormActions({
  onCancel,
  cancelLabel = "Cancel",
  submitLabel = "Save",
  submittingLabel = "Saving...",
  isSubmitting = false,
  disabled = false,
  align = "right",
  className,
}) {
  const alignmentClasses = {
    right: "justify-end",
    left: "justify-start",
    between: "justify-between",
  };

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2 pt-4",
        alignmentClasses[align] || alignmentClasses.right,
        className
      )}
    >
      {onCancel ? (
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isSubmitting}
        >
          {cancelLabel}
        </Button>
      ) : null}
      <Button type="submit" disabled={disabled || isSubmitting}>
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>{submittingLabel}</span>
          </>
        ) : (
          submitLabel
        )}
      </Button>
    </div>
  );
}

export { FormActions };
