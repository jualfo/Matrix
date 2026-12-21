import type { ProviderHealth, ProviderStatusItem } from "@/components/arc/provider-status/provider-status-types";

export type MonitorRow = { id: string; name: string; kind: "http" | "tcp" | "ssl"; target: string; status: "up" | "down" | "unknown"; consecutiveFailures: number; lastCheckAt: Date | null; lastError: string | null };
export type MonitorCheck = { monitorId: string; ok: boolean; latencyMs: number | null; error: string | null; createdAt: Date };

const DAY = 86_400_000;
const KIND = { http: "Web", tcp: "Puerto", ssl: "SSL" } as const;
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

function median(xs: number[]) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

/**
 * Estado de los monitores con sus comprobaciones reales (Matrix guarda 30 días): disponibilidad diaria = comprobaciones correctas,
 * latencia = mediana de las últimas 50 correctas. Caído si el monitor está «down»; con fallos si la última comprobación falló.
 */
export function monitorHealth(monitors: MonitorRow[], checks: MonitorCheck[], now = new Date()): Omit<ProviderStatusItem, "mark">[] {
  return monitors.map((m) => {
    const mine = checks.filter((c) => c.monitorId === m.id).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const days = Array.from({ length: 30 }, (_, i) => {
      const date = isoDay(new Date(now.getTime() - (29 - i) * DAY));
      const that = mine.filter((c) => isoDay(c.createdAt) === date);
      const failed = that.filter((c) => !c.ok).length;
      return {
        date,
        uptime: that.length ? ((that.length - failed) / that.length) * 100 : null,
        note: that.length ? `${that.length} comprobaciones${failed ? `, ${failed} fallidas` : ""}` : undefined,
      };
    });
    const ok = mine.filter((c) => c.ok && c.latencyMs != null).slice(-50);
    const status: ProviderHealth = m.status === "down" ? "outage" : m.consecutiveFailures > 0 ? "degraded" : "operational";
    const lastFail = [...mine].reverse().find((c) => !c.ok);
    const incident =
      status === "operational"
        ? undefined
        : {
            id: `${m.id}-down`,
            title: m.lastError ?? lastFail?.error ?? "No responde",
            updates: [
              {
                stage: "investigating" as const,
                at: m.lastCheckAt ?? lastFail?.createdAt ?? now,
                message: status === "outage" ? `Caído tras ${m.consecutiveFailures} comprobaciones fallidas seguidas.` : "La última comprobación falló; si vuelve a fallar se avisa.",
              },
            ],
          };
    return { id: m.id, name: m.name, detail: `${KIND[m.kind]} · ${m.target}`, status, latencyMs: median(ok.map((c) => c.latencyMs as number)), days, incident };
  });
}
