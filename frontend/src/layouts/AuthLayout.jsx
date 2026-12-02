import { Outlet } from "react-router";
import { ThemeControl } from "@/layouts/components/Topbar";

function AuthLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex h-14 items-center justify-between border-b border-border bg-card px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <img
            src="/Nexora_Lg.jpg"
            alt="Nexora ERP logo"
            className="h-9 w-9 shrink-0 rounded-full border border-border/60 object-cover"
          />
          <span className="text-sm font-semibold tracking-tight text-foreground">
            Nexora ERP
          </span>
        </div>
        <ThemeControl />
      </header>

      <main className="flex flex-1 items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

export { AuthLayout };
