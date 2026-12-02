import { Link } from "react-router";
import { ArrowLeftRight, Boxes, Scale, Warehouse } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const QUICK_LINKS = [
  {
    label: "View Products",
    to: "/catalogue/products",
    icon: Boxes,
  },
  {
    label: "View Warehouses",
    to: "/warehouses",
    icon: Warehouse,
  },
  {
    label: "Stock Balances",
    to: "/inventory/balances",
    icon: Scale,
  },
  {
    label: "Stock Movements",
    to: "/inventory/movements",
    icon: ArrowLeftRight,
  },
];

function QuickActionsSection() {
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
          {QUICK_LINKS.map((item) => {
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
