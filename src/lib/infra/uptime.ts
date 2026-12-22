import type { Day, Incident, Series, Service } from "@/components/arc/blocks/uptime-status/uptime-data";
import type { MonitorCheck, MonitorRow } from "./monitor-health";

const DAY = 86_400_000;
const DAYS = 90;
const POINTS = 48;
const TZ = "America/Santo_Domingo";
/** Santo Domingo no tiene horario de verano: UTC-4 todo el año. */
const OFFSET = -4 * 3_600_000;

const localMidnight = (t: number) => Math.floor((t + OFFSET) / DAY) * DAY - OFFSET;
const hhmm = (t: number) => new Intl.DateTimeFormat("es-DO", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(t));
const stamp = (t: number) => new Intl.DateTimeFormat("es-DO", { timeZone: TZ, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(t)).replace(".", "");

function pct(xs: number[], p: number) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))];
}

export type UptimeData = { services: Service[]; days: Record<string, Day[]>; incidents: Incident[]; series: Record<string, Series>; firstDay: number; stamps: string[]; updated: string };

/**
 * Convierte las comprobaciones reales en los datos del bloque de disponibilidad:
 * un incidente es una racha de comprobaciones fallidas seguidas; sus minutos son downtime.
 * Si la racha llega a 3 fallos es «caído», si no «con fallos».
 */
export function buildUptime(monitors: (MonitorRow & { intervalSec: number; lastLatencyMs: number | null })[], checks: MonitorCheck[], now = new Date()): UptimeData {
  const t = now.getTime();
  const firstDay = localMidnight(t) - (DAYS - 1) * DAY;
  const dayOf = (ms: number) => Math.floor((localMidnight(ms) - firstDay) / DAY);
  const bucketStart = Math.floor(t / 1_800_000) * 1_800_000 - (POINTS - 1) * 1_800_000;
  const stamps = Array.from({ length: POINTS }, (_, i) => stamp(bucketStart + i * 1_800_000));

  const services: Service[] = [];
  const days: Record<string, Day[]> = {};
  const series: Record<string, Series> = {};
  const incidents: Incident[] = [];

  for (const m of monitors) {
    const mine = checks.filter((c) => c.monitorId === m.id).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const ok = mine.filter((c) => c.ok && c.latencyMs != null).map((c) => c.latencyMs!);
    const typical = pct(ok, 0.95);
    services.push({
      id: m.id,
      name: m.name,
      detail: m.target,
      kind: m.kind,
      target: Math.max(300, Math.ceil((typical * 1.5) / 100) * 100),
      down: m.status === "down",
      href: `/infra/monitores/${m.id}`,
    });

    const counts = new Array(DAYS).fill(0);
    for (const c of mine) {
      const d = dayOf(c.createdAt.getTime());
      if (d >= 0 && d < DAYS) counts[d]++;
    }
    days[m.id] = counts.map((n) => ({ status: "operational", minutes: 0, incidents: [], checks: n }));

    const p50: number[] = [], p95: number[] = [];
    for (let i = 0; i < POINTS; i++) {
      const from = bucketStart + i * 1_800_000, to = from + 1_800_000;
      const xs = mine.filter((c) => c.ok && c.latencyMs != null && c.createdAt.getTime() >= from && c.createdAt.getTime() < to).map((c) => c.latencyMs!);
      p50.push(Math.round(pct(xs, 0.5)));
      p95.push(Math.round(pct(xs, 0.95)));
    }
    // Huecos sin datos toman el valor anterior para que la línea no caiga a cero.
    for (let i = 1; i < POINTS; i++) if (!p50[i] && p50[i - 1]) { p50[i] = p50[i - 1]; p95[i] = p95[i - 1]; }
    for (let i = POINTS - 2; i >= 0; i--) if (!p50[i] && p50[i + 1]) { p50[i] = p50[i + 1]; p95[i] = p95[i + 1]; }
    series[m.id] = { p50, p95 };

    // Rachas de fallos → incidentes.
    let run: MonitorCheck[] = [];
    const flush = (endedAt: number | null) => {
      if (!run.length) return;
      const start = run[0].createdAt.getTime();
      const end = endedAt ?? t;
      const minutes = Math.max(1, Math.round((end - start) / 60_000));
      const day = dayOf(start);
      if (day >= 0 && day < DAYS) {
        const reason = run[run.length - 1].error || run[0].error || "No respondió";
        const updates: Incident["updates"] = [{ id: "i", status: "Investigando", time: hhmm(start), body: `Falló la comprobación: ${reason}` }];
        if (endedAt) updates.unshift({ id: "r", status: "Resuelto", time: hhmm(endedAt), body: `Volvió a responder tras ${run.length} ${run.length === 1 ? "fallo" : "fallos"}.` });
        incidents.push({
          id: `${m.id}-${start}`,
          title: `${m.name} ${run.length >= 3 ? "caído" : "con fallos"}`,
          services: [m.id],
          severity: run.length >= 3 ? "outage" : "degraded",
          day,
          start: hhmm(start),
          minutes,
          updates,
          ongoing: !endedAt,
        });
      }
      run = [];
    };
    for (const c of mine) {
      if (!c.ok) run.push(c);
      else flush(c.createdAt.getTime());
    }
    flush(null);
  }

  incidents.sort((a, b) => b.day - a.day || b.start.localeCompare(a.start));
  const last = monitors.reduce<number>((acc, m) => Math.max(acc, m.lastCheckAt?.getTime() ?? 0), 0);
  return { services, days, incidents: incidents.slice(0, 200), series, firstDay, stamps, updated: last ? hhmm(last) : "—" };
}
