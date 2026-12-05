import { Link } from "react-router";
import { ArrowLeftRight, Boxes, Scale, Warehouse } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuthStore } from "@/features/auth/auth.store";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";

const QUICK_LINKS = [
  {
    label: "View Products",
    to: "/catalogue/products",
    icon: Boxes,
    permission: PERMISSIONS.CATALOGUE_VIEW,
  },
  {
    label: "View Warehouses",
    to: "/warehouses",
    icon: Warehouse,
    permission: PERMISSIONS.WAREHOUSES_VIEW,
  },
  {
    label: "Stock Balances",
    to: "/inventory/balances",
    icon: Scale,
    permission: PERMISSIONS.INVENTORY_BALANCES_VIEW,
  },
  {
    label: "Stock Movements",
    to: "/inventory/movements",
    icon: ArrowLeftRight,
    permission: PERMISSIONS.INVENTORY_MOVEMENTS_VIEW,
  },
];

function QuickActionsSection() {
  const user = useAuthStore((state) => state.user);
  const visibleLinks = QUICK_LINKS.filter((item) =>
    hasPermission(user, item.permission)
  );

  if (visibleLinks.length === 0) {
    return null;
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle>Quick Navigation</CardTitle>
        <CardDescription>
          Jump directly to available catalogue, warehouse, and inventory views.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-2.5">
          {visibleLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Button key={item.to} asChild variant="outline" size="sm">
                <Link to={item.to}>
                  <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              </Button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

export { QuickActionsSection };
