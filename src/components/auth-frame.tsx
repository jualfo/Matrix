/** `bare`: el contenido ya es una tarjeta (p. ej. un bloque de Arc) y necesita más ancho. */
export function AuthFrame({ title, subtitle, bare, children }: { title: string; subtitle?: string; bare?: boolean; children: React.ReactNode }) {
  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden px-4">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 50% 0%, color-mix(in oklch, var(--brand) 25%, transparent), transparent 55%), linear-gradient(var(--border) 1px, transparent 1px), linear-gradient(90deg, var(--border) 1px, transparent 1px)",
          backgroundSize: "100% 100%, 32px 32px, 32px 32px",
        }}
      />
      <div className={`relative w-full ${bare ? "max-w-[34rem] py-6" : "max-w-sm"}`}>
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <div className="grid size-11 place-items-center rounded-xl bg-brand/15 font-mono text-lg font-bold text-brand ring-1 ring-brand/30">M</div>
          <div className="grid gap-1">
            <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
            {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
          </div>
        </div>
        {bare ? children : <div className="rounded-xl border border-border bg-card/80 p-5 shadow-xl backdrop-blur">{children}</div>}
      </div>
    </div>
  );
}
