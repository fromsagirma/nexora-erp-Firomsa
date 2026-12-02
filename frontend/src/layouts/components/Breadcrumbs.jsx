import { Fragment } from "react";
import { Link, useLocation } from "react-router";
import { ChevronRight } from "lucide-react";
import { ROUTE_BREADCRUMBS } from "@/layouts/components/navigation.config";
import { cn } from "@/lib/utils";

function Breadcrumbs({ className }) {
  const { pathname } = useLocation();
  const items = ROUTE_BREADCRUMBS[pathname] || [
    { label: "Dashboard", to: "/" },
    { label: "Page" },
  ];

  return (
    <nav aria-label="Breadcrumb" className={cn("min-w-0", className)}>
      <ol className="flex items-center gap-1.5 text-sm">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <Fragment key={`${item.label}-${index}`}>
              {index > 0 ? (
                <li
                  aria-hidden="true"
                  className={cn(
                    "text-muted-foreground",
                    !item.to && !isLast && "hidden sm:block"
                  )}
                >
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                </li>
              ) : null}
              <li className="min-w-0">
                {isLast ? (
                  <span
                    aria-current="page"
                    className="block max-w-[140px] truncate font-medium text-foreground sm:max-w-none"
                  >
                    {item.label}
                  </span>
                ) : item.to ? (
                  <Link
                    to={item.to}
                    className="block max-w-[100px] truncate rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:max-w-none"
                  >
                    {item.label}
                  </Link>
                ) : (
                  <span className="hidden text-muted-foreground sm:inline">
                    {item.label}
                  </span>
                )}
              </li>
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}

export { Breadcrumbs };
