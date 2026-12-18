import { cn } from "@/lib/utils";

export function StatusDot({ status, className }: { status: "up" | "down" | "unknown" | string; className?: string }) {
  return (
    <span
      className={cn("inline-block size-2 shrink-0 rounded-full", status === "up" ? "bg-success" : status === "down" ? "bg-destructive animate-pulse" : "bg-muted-foreground/50", className)}
      aria-label={status === "up" ? "Funcionando" : status === "down" ? "Caído" : "Sin datos"}
    />
  );
}

export function UptimeBar({ checks }: { checks: { ok: boolean; createdAt: Date; latencyMs: number | null; error: string | null }[] }) {
  const list = [...checks].reverse();
  return (
    <div className="flex h-8 items-end gap-px">
      {list.map((c, i) => (
        <span
          key={i}
          title={`${c.createdAt.toLocaleString("es-DO", { timeZone: "America/Santo_Domingo" })} · ${c.ok ? `${c.latencyMs} ms` : c.error}`}
          className={cn("w-1.5 rounded-sm", c.ok ? "bg-success/70" : "bg-destructive")}
          style={{ height: c.ok ? `${Math.max(20, Math.min(100, ((c.latencyMs ?? 0) / 1500) * 100))}%` : "100%" }}
        />
      ))}
    </div>
  );
}
