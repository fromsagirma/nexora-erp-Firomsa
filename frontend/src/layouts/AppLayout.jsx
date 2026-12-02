import { useState } from "react";
import { Outlet } from "react-router";
import { X } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Sidebar } from "@/layouts/components/Sidebar";
import { Topbar } from "@/layouts/components/Topbar";
import { MainContent } from "@/layouts/components/MainContent";
import { useAuthStore } from "@/features/auth/auth.store";
import { useUiStore } from "@/store/ui.store";

function AppLayout() {
  const sidebarCollapsed = useUiStore((state) => state.sidebarCollapsed);
  const toggleSidebar = useUiStore((state) => state.toggleSidebar);
  const setSidebarCollapsed = useUiStore((state) => state.setSidebarCollapsed);
  const forbiddenNotice = useAuthStore((state) => state.forbiddenNotice);
  const clearForbiddenNotice = useAuthStore((state) => state.clearForbiddenNotice);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex h-screen overflow-hidden bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:outline-none focus:ring-2 focus:ring-ring"
      >
        Skip to main content
      </a>

      <Sidebar
        collapsed={sidebarCollapsed}
        onExpandSidebar={() => setSidebarCollapsed(false)}
        mobileOpen={mobileOpen}
        onMobileOpenChange={setMobileOpen}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Topbar
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={toggleSidebar}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />
        <MainContent>
          {forbiddenNotice ? (
            <Alert variant="warning" className="items-center justify-between">
              <div className="space-y-1">
                <AlertTitle>Access denied</AlertTitle>
                <AlertDescription>{forbiddenNotice}</AlertDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Dismiss access denied notice"
                onClick={clearForbiddenNotice}
                className="h-7 w-7 shrink-0"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Alert>
          ) : null}
          <Outlet />
        </MainContent>
      </div>
    </div>
  );
}

export { AppLayout };
