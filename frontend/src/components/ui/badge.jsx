import { forwardRef } from "react";
import { cn } from "@/lib/utils";
import { badgeVariants } from "@/components/ui/badge.variants";

const Badge = forwardRef(function Badge({ className, variant, ...props }, ref) {
  return (
    <span
      ref={ref}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
});

export { Badge };
