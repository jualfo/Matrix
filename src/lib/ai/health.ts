import type { ProviderHealth, ProviderStatusItem } from "@/components/arc/provider-status/provider-status-types";

/** Una respuesta de la IA, lo justo para medir la salud del proveedor. */
export type AiReply = { provider: string; createdAt: Date; durationMs: number | null; error: string | null };
export type ProviderHealthInput = { id: string; name: string; detail: string; connected: boolean; installed: boolean };

const DAY = 86_400_000;
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

function median(xs: number[]) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

/**
 * Salud de cada proveedor de IA según las respuestas reales de IA 360: cada día, el porcentaje de respuestas sin error;
 * la latencia es la mediana de las últimas 50 respuestas correctas, y el estado de ahora sale de las últimas cinco.
 */
export function providerHealth(providers: ProviderHealthInput[], replies: AiReply[], now = new Date()): Omit<ProviderStatusItem, "mark">[] {
  return providers.map((p) => {
    const mine = replies.filter((r) => r.provider === p.id).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const days = Array.from({ length: 30 }, (_, i) => {
      const date = isoDay(new Date(now.getTime() - (29 - i) * DAY));
      const that = mine.filter((r) => isoDay(r.createdAt) === date);
      const failed = that.filter((r) => r.error).length;
      return {
        date,
        uptime: that.length ? ((that.length - failed) / that.length) * 100 : null,
        note: that.length ? `${that.length} ${that.length === 1 ? "respuesta" : "respuestas"}${failed ? `, ${failed} con error` : ""}` : undefined,
      };
    });
    const ok = mine.filter((r) => !r.error && r.durationMs != null).slice(-50);
    const recent = mine.slice(-5);
    const recentErrors = recent.filter((r) => r.error).length;
    let status: ProviderHealth = "operational";
    if (!p.connected) status = "outage";
    else if (recent.length && recentErrors === recent.length) status = "outage";
    else if (recentErrors > 0) status = "degraded";
    const last = mine.at(-1);
    const incident = !p.connected
      ? { id: `${p.id}-off`, title: p.installed ? "Falta iniciar sesión en el servidor" : "El CLI no está instalado", updates: [{ stage: "identified" as const, at: "Ahora", message: "Sigue los pasos de abajo para conectarlo." }] }
      : last?.error
        ? { id: `${p.id}-err`, title: "La última respuesta falló", updates: [{ stage: "investigating" as const, at: last.createdAt, message: last.error }] }
        : undefined;
    return { id: p.id, name: p.name, detail: p.detail, status, latencyMs: median(ok.map((r) => r.durationMs as number)), days, incident };
  });
}
