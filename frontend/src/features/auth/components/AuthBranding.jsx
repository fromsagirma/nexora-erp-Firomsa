function AuthBranding() {
  return (
    <div className="flex items-center gap-3">
      <img
        src="/Nexora_Lg.jpg"
        alt="Nexora ERP logo"
        className="h-11 w-11 shrink-0 rounded-full border border-border/60 object-cover shadow-sm"
      />
      <div>
        <p className="text-base font-semibold tracking-tight text-foreground">
          Nexora ERP
        </p>
        <p className="text-xs text-muted-foreground">
          Supply Chain &amp; Inventory Operations
        </p>
      </div>
    </div>
  );
}

export { AuthBranding };
