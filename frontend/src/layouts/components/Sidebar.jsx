import { useState } from "react";
import { NavLink, useLocation } from "react-router";
import { ChevronDown, ChevronRight } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { NAVIGATION_ITEMS } from "@/layouts/components/navigation.config";
import { useAuthStore } from "@/features/auth/auth.store";
import { hasPermission } from "@/lib/permissions";
import { cn } from "@/lib/utils";

function SidebarBrand({ collapsed = false }) {
  return (
    <div
      className={cn(
        "flex h-14 shrink-0 items-center border-b border-border px-3",
        collapsed ? "justify-center" : "gap-2.5 px-4"
      )}
    >
      <img
        src="/Nexora_Lg.jpg"
        alt="Nexora ERP logo"
        className="h-8 w-8 shrink-0 rounded-full border border-border/60 object-cover"
      />
      {!collapsed ? (
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold tracking-tight text-foreground">
            Nexora ERP
          </p>
          <p className="truncate text-xs text-muted-foreground">
            Supply Chain
          </p>
        </div>
      ) : null}
    </div>
  );
}

function isNavItemAllowed(user, item) {
  if (item.permission) {
    return hasPermission(user, item.permission);
  }
  return true;
}

function SidebarNav({ collapsed = false, onNavigate, onExpandSidebar }) {
  const { pathname } = useLocation();
  const user = useAuthStore((state) => state.user);
  const [openGroups, setOpenGroups] = useState({});

  const visibleItems = NAVIGATION_ITEMS.reduce((acc, item) => {
    if (item.children) {
      const visibleChildren = item.children.filter((child) =>
        isNavItemAllowed(user, child)
      );
      if (visibleChildren.length > 0) {
        acc.push({ ...item, children: visibleChildren });
      }
      return acc;
    }

    if (isNavItemAllowed(user, item)) {
      acc.push(item);
    }
    return acc;
  }, []);

  const toggleGroup = (id, currentlyOpen) => {
    if (collapsed) {
      onExpandSidebar?.();
      setOpenGroups((prev) => ({ ...prev, [id]: true }));
      return;
    }
    setOpenGroups((prev) => ({ ...prev, [id]: !currentlyOpen }));
  };

  return (
    <nav aria-label="Main navigation" className="flex-1 space-y-1 overflow-y-auto p-2">
      {visibleItems.map((item) => {
        const Icon = item.icon;

        if (item.children) {
          const isGroupActive = item.children.some((child) =>
            pathname.startsWith(child.to)
          );
          const isOpen = openGroups[item.id] ?? isGroupActive;

          return (
            <div key={item.id} className="space-y-1">
              <button
                type="button"
                onClick={() => toggleGroup(item.id, isOpen)}
                aria-expanded={collapsed ? false : isOpen}
                aria-label={collapsed ? item.label : undefined}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "flex w-full items-center rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  collapsed ? "justify-center" : "justify-between",
                  isGroupActive
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-surface-soft hover:text-foreground"
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {!collapsed ? <span>{item.label}</span> : null}
                </span>
                {!collapsed ? (
                  isOpen ? (
                    <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )
                ) : null}
              </button>

              {!collapsed && isOpen ? (
                <div className="ml-4 space-y-1 border-l border-border pl-2.5">
                  {item.children.map((child) => {
                    const ChildIcon = child.icon;
                    return (
                      <NavLink
                        key={child.id}
                        to={child.to}
                        onClick={onNavigate}
                        className={({ isActive }) =>
                          cn(
                            "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm transition-colors",
                            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            isActive
                              ? "bg-primary font-medium text-primary-foreground"
                              : "text-muted-foreground hover:bg-surface-soft hover:text-foreground"
                          )
                        }
                      >
                        <ChildIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{child.label}</span>
                      </NavLink>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        }

        return (
          <NavLink
            key={item.id}
            to={item.to}
            end={item.to === "/"}
            onClick={onNavigate}
            aria-label={collapsed ? item.label : undefined}
            title={collapsed ? item.label : undefined}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                collapsed && "justify-center",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-surface-soft hover:text-foreground"
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!collapsed ? <span className="truncate">{item.label}</span> : null}
          </NavLink>
        );
      })}
    </nav>
  );
}

function Sidebar({ collapsed, onExpandSidebar, mobileOpen, onMobileOpenChange }) {
  return (
    <>
      <aside
        aria-label="Sidebar"
        className={cn(
          "hidden shrink-0 flex-col border-r border-border bg-card transition-[width] duration-200 md:flex",
          collapsed ? "w-16" : "w-64"
        )}
      >
        <SidebarBrand collapsed={collapsed} />
        <SidebarNav collapsed={collapsed} onExpandSidebar={onExpandSidebar} />
      </aside>

      <Sheet open={mobileOpen} onOpenChange={onMobileOpenChange}>
        <SheetContent side="left" className="flex w-72 flex-col p-0">
          <SheetHeader className="sr-only">
            <SheetTitle>Nexora ERP Navigation</SheetTitle>
            <SheetDescription>Primary application navigation menu</SheetDescription>
          </SheetHeader>
          <SidebarBrand collapsed={false} />
          <SidebarNav
            collapsed={false}
            onNavigate={() => onMobileOpenChange?.(false)}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}

export { Sidebar };
