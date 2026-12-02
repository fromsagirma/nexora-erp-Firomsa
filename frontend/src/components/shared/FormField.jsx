import { cloneElement, isValidElement, useId } from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

function FormField({
  id: idProp,
  label,
  required = false,
  description,
  error,
  children,
  className,
}) {
  const generatedId = useId();
  const fieldId = idProp || generatedId;
  const descriptionId = description ? `${fieldId}-description` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [descriptionId, errorId].filter(Boolean).join(" ") || undefined;

  const controlProps = {
    id: fieldId,
    "aria-invalid": error ? "true" : undefined,
    "aria-describedby": describedBy,
  };

  let renderedControl = children;
  if (typeof children === "function") {
    renderedControl = children(controlProps);
  } else if (isValidElement(children)) {
    renderedControl = cloneElement(children, controlProps);
  }

  return (
    <div className={cn("space-y-1.5", className)}>
      {label ? (
        <Label htmlFor={fieldId} className="flex items-center gap-1">
          <span>{label}</span>
          {required ? (
            <span aria-hidden="true" className="text-destructive">
              *
            </span>
          ) : null}
        </Label>
      ) : null}

      {renderedControl}

      {description ? (
        <p id={descriptionId} className="text-xs text-muted-foreground">
          {description}
        </p>
      ) : null}

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export { FormField };
