/** Datos y matemática del bloque de disponibilidad. Matrix pasa los monitores reales: días, incidentes y latencias. */

export type ServiceId = string;
export type DayStatus = "operational" | "degraded" | "outage";
export type Update = { id: string; status: "Investigando" | "Resuelto"; time: string; body: string };
export type Incident = { id: string; title: string; services: ServiceId[]; severity: Exclude<DayStatus, "operational">; day: number; start: string; minutes: number; updates: Update[]; ongoing?: boolean };
export type ServiceKind = "http" | "tcp" | "ssl" | "server";
export type Service = { id: ServiceId; name: string; detail: string; kind: ServiceKind; target: number; down?: boolean; href?: string };
export type Day = { status: DayStatus; minutes: number; incidents: Incident[]; checks?: number };
export type Series = { p50: number[]; p95: number[] };

export const DAYS = 90;
export const TODAY = DAYS - 1;
export const POINTS = 48;
export const STATUS_LABEL: Record<DayStatus, string> = { operational: "Operativo", degraded: "Con fallos", outage: "Caído" };
/** Bars dip on bad days, so severity reads from shape as well as color. */
export const BAR_HEIGHT = 34;
export const DIP: Record<DayStatus, number> = { operational: 1, degraded: .64, outage: .34 };

/** Reloj del bloque: día 0 (medianoche local en ms UTC) y la etiqueta de cada punto de las últimas 24 h. Lo fija el componente al pintar. */
const clock = { first: 0, stamps: [] as string[], tz: "America/Santo_Domingo" };
export function setUptimeClock(first: number, stamps: string[], tz = clock.tz) { clock.first = first; clock.stamps = stamps; clock.tz = tz; }
const dateOf = (day: number) => new Date(clock.first + day * 86_400_000 + 12 * 3_600_000);
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-DO", { timeZone: clock.tz, ...o });
export const shortDate = (day: number) => fmt({ day: "numeric", month: "short" }).format(dateOf(day)).replace(".", "");
export const longDate = (day: number) => fmt({ weekday: "short", day: "numeric", month: "short" }).format(dateOf(day)).replace(/\./g, "");

export function daysFor(id: ServiceId, incidents: Incident[], base?: Day[]): Day[] {
  const RANK: Record<DayStatus, number> = { operational: 0, degraded: 1, outage: 2 };
  const days: Day[] = Array.from({ length: DAYS }, (_, i) => ({ status: "operational", minutes: 0, incidents: [], checks: base?.[i]?.checks }));
  for (const incident of incidents) {
    if (!incident.services.includes(id)) continue;
    const day = days[incident.day];
    if (!day) continue;
    day.minutes += incident.minutes;
    day.incidents.push(incident);
    if (RANK[incident.severity] > RANK[day.status]) day.status = incident.severity;
  }
  return days;
}
/** Uptime only counts days that have checks; minutes of incidents are downtime. */
export const uptimeOf = (days: Day[]) => {
  const counted = days.filter(d => d.checks !== 0);
  if (!counted.length) return 100;
  return Math.round((1 - Math.min(counted.length * 1440, counted.reduce((total, day) => total + day.minutes, 0)) / (counted.length * 1440)) * 1e4) / 100;
};
export const dayUptime = (day: Day) => Math.round((1 - Math.min(1440, day.minutes) / 1440) * 1e4) / 100;

export const timeAt = (index: number) => clock.stamps[index]?.slice(-5) ?? "";
export const stampAt = (index: number) => clock.stamps[index] ?? "";
export const X_TICKS = [6, 18, 30, 42];

/** Up to five intervals on round steps, so gridlines always land on readable values. */
export function niceScale(max: number) {
  const step = [50, 100, 200, 250, 500, 1000, 2000].find(candidate => max / candidate <= 5) ?? 2000;
  const top = Math.ceil(max / step) * step;
  return { top, ticks: Array.from({ length: top / step + 1 }, (_, index) => index * step) };
}

export const CHART = { height: 216, top: 12, right: 36, bottom: 30, left: 44 };
export const PLOT_H = CHART.height - CHART.top - CHART.bottom;
export const plotX = (index: number, width: number) => CHART.left + index * Math.max(40, width - CHART.left - CHART.right) / (POINTS - 1);
export const plotY = (value: number, top: number) => CHART.top + (1 - value / Math.max(1, top)) * PLOT_H;
export const mix = (from: number[], to: number[], t: number) => to.map((value, index) => from[index] + (value - from[index]) * t);

const fixed = (value: number) => Math.round(value * 100) / 100;
/** Monotone cubic tangents (the same rule as d3's monotoneX), so the curve never overshoots a sample. */
function slopes(ys: number[], step: number) {
  const n = ys.length, secant = ys.slice(1).map((value, index) => (value - ys[index]) / step), m = new Array<number>(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const a = secant[i - 1], b = secant[i];
    m[i] = (Math.sign(a) + Math.sign(b)) * Math.min(Math.abs(a), Math.abs(b), .25 * Math.abs(a + b));
  }
  m[0] = (3 * secant[0] - m[1]) / 2;
  m[n - 1] = (3 * secant[n - 2] - m[n - 2]) / 2;
  return m;
}
function curve(ys: number[], m: number[], step: number, reverse: boolean, lead: "M" | "L") {
  const n = ys.length, h = step / 3, dir = reverse ? -1 : 1, x = (i: number) => CHART.left + i * step;
  const at = (k: number) => reverse ? n - 1 - k : k;
  let d = `${lead}${fixed(x(at(0)))} ${fixed(ys[at(0)])}`;
  for (let k = 1; k < n; k++) {
    const a = at(k - 1), b = at(k);
    d += `C${fixed(x(a) + dir * h)} ${fixed(ys[a] + dir * m[a] * h)} ${fixed(x(b) - dir * h)} ${fixed(ys[b] - dir * m[b] * h)} ${fixed(x(b))} ${fixed(ys[b])}`;
  }
  return d;
}

export type Geometry = { p50: string; p95: string; band: string; hoverX: number; dot50: number; dot95: number; label50: number; label95: number; targetY: number };
/** Every path, dot and label for one frame. `values` holds p50 then p95; `hover` is -1 when nothing is inspected. */
export function geometry(values: number[], top: number, width: number, hover: number, target: number): Geometry {
  const step = Math.max(40, width - CHART.left - CHART.right) / (POINTS - 1);
  const p50 = values.slice(0, POINTS).map(value => plotY(value, top)), p95 = values.slice(POINTS).map(value => plotY(value, top));
  const m50 = slopes(p50, step), m95 = slopes(p95, step);
  const line95 = curve(p95, m95, step, false, "M");
  const i = Math.max(0, Math.min(POINTS - 1, Math.round(hover)));
  // End labels keep 14px apart so p50 and p95 never collide when the lines converge.
  let label95 = p95[POINTS - 1], label50 = p50[POINTS - 1];
  if (label50 - label95 < 14) { const mid = (label50 + label95) / 2; label95 = mid - 7; label50 = mid + 7; }
  const floor = CHART.top + PLOT_H;
  if (label50 > floor - 2) { label95 -= label50 - floor + 2; label50 = floor - 2; }
  return {
    p50: curve(p50, m50, step, false, "M"), p95: line95, band: `${line95}${curve(p50, m50, step, true, "L")}Z`,
    hoverX: Math.round(CHART.left + i * step) + .5, dot50: p50[i], dot95: p95[i], label50, label95,
    targetY: Math.round(plotY(target, top)) + .5,
  };
}
