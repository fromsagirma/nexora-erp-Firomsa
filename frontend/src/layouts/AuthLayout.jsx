import { Outlet } from "react-router";
import { ThemeControl } from "@/layouts/components/Topbar";

function AuthLayout() {
  return (
    <div className="relative flex min-h-screen flex-col bg-gradient-to-br from-background via-surface-soft to-primary/10 text-foreground dark:from-background dark:via-background dark:to-primary/15">
      <header className="relative z-10 flex h-14 items-center justify-between border-b border-border/80 bg-card/90 px-4 backdrop-blur-sm sm:px-6">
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

      <main className="relative z-10 flex flex-1 items-center justify-center p-4 sm:p-6 lg:p-8">
        <div className="w-full max-w-4xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

export { AuthLayout };
