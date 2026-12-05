import { Boxes, ShoppingBag, ShoppingCart } from "lucide-react";

const WORKFLOW_PILLARS = [
  {
    label: "Purchasing",
    detail: "POs & Partial Receiving",
    icon: ShoppingBag,
  },
  {
    label: "Inventory",
    detail: "Atomic Stock & Transfers",
    icon: Boxes,
  },
  {
    label: "Sales",
    detail: "Reservations & Fulfillment",
    icon: ShoppingCart,
  },
];

function AuthBranding() {
  return (
    <aside
      aria-label="Nexora ERP platform overview"
      className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#0A1638] via-[#0F2458] to-[#173B8F] p-8 text-white md:flex lg:p-10"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-primary/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 -left-16 h-56 w-56 rounded-full bg-blue-400/15 blur-3xl"
      />

      <div className="relative space-y-6">
        <div className="flex items-center gap-3">
          <img
            src="/Nexora_Lg.jpg"
            alt="Nexora ERP logo"
            className="h-11 w-11 shrink-0 rounded-full border border-white/20 object-cover shadow-sm"
          />
          <div>
            <p className="text-base font-semibold tracking-tight text-white">
              Nexora ERP
            </p>
            <p className="text-xs text-blue-200/90">
              Supply Chain &amp; Inventory Operations
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <h1 className="text-2xl font-bold leading-tight tracking-tight text-white lg:text-3xl">
            Your Operations.
            <br />
            Connected. Controlled.
          </h1>
          <p className="text-sm leading-relaxed text-blue-100/90">
            Unify procurement, real-time warehouse stock, and sales fulfillment
            in one atomic, role-governed ERP workspace.
          </p>
        </div>

        <div className="rounded-xl border border-white/15 bg-white/[0.06] p-4 backdrop-blur-sm">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-blue-200">
            Core ERP Flow
          </p>
          <div className="grid grid-cols-3 gap-2.5">
            {WORKFLOW_PILLARS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="rounded-lg border border-white/10 bg-white/[0.05] p-3"
                >
                  <Icon
                    className="mb-1.5 h-4 w-4 text-blue-300"
                    aria-hidden="true"
                  />
                  <p className="text-xs font-semibold text-white">{item.label}</p>
                  <p className="mt-1 text-xs leading-snug text-blue-100/80">
                    {item.detail}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="relative mt-8 flex items-center justify-between border-t border-white/15 pt-4 text-xs text-blue-200/90">
        <span>Nexora Technologies</span>
        <span>RBAC &bull; Audit Ledger</span>
      </div>
    </aside>
  );
}

function AuthBrandingCompact() {
  return (
    <div className="flex items-center gap-3 md:hidden">
      <img
        src="/Nexora_Lg.jpg"
        alt="Nexora ERP logo"
        className="h-10 w-10 shrink-0 rounded-full border border-border/60 object-cover shadow-sm"
      />
      <div>
        <p className="text-sm font-semibold tracking-tight text-foreground">
          Your Operations. Connected. Controlled.
        </p>
        <p className="text-xs text-muted-foreground">
          Purchasing &rarr; Inventory &rarr; Sales
        </p>
      </div>
    </div>
  );
}

export { AuthBranding, AuthBrandingCompact };
