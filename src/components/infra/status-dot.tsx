import { cn } from "@/lib/utils";

export function StatusDot({ status, className }: { status: "up" | "down" | "unknown" | string; className?: string }) {
  return (
    <span
      className={cn("inline-block size-2 shrink-0 rounded-full", status === "up" ? "bg-success ring-2 ring-success/20" : status === "down" ? "bg-destructive ring-2 ring-destructive/20 motion-safe:animate-pulse" : "bg-muted-foreground/50", className)}
      role="img" aria-label={status === "up" ? "Funcionando" : status === "down" ? "Caído" : "Sin datos"}
    />
  );
}

export function UptimeBar({ checks }: { checks: { ok: boolean; createdAt: Date; latencyMs: number | null; error: string | null }[] }) {
  const list = [...checks].reverse();
  return (
    <div className="grid min-w-0 grid-cols-1 gap-1">
      <span className="text-xs tabular-nums text-muted-foreground">
        {list.length ? `${(100 * list.filter(c => c.ok).length / list.length).toFixed(1)} % disponible · ${list.length} comprobaciones` : "Sin comprobaciones"}
      </span>
      <div className="flex h-8 min-w-0 items-end gap-px">
      {list.map((c, i) => (
        <span
          key={i}
          title={`${c.createdAt.toLocaleString("es-DO", { timeZone: "America/Santo_Domingo" })} · ${c.ok ? `${c.latencyMs} ms` : c.error}`}
          className={cn("min-w-0 flex-1 rounded-sm", c.ok ? "bg-success/70" : "bg-destructive")}
          style={{ height: c.ok ? `${Math.max(20, Math.min(100, ((c.latencyMs ?? 0) / 1500) * 100))}%` : "100%" }}
        />
      ))}
      </div>
    </div>
  );
}
