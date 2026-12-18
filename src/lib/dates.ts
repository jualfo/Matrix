/** Fechas en hora de Santo Domingo (UTC-4 todo el año). */
export const TZ = "America/Santo_Domingo";

export function todayLocal(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: TZ });
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 0 = lunes … 6 = domingo */
export function weekdayMon(day: string): number {
  return (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
}

export function startOfWeek(day: string) {
  return addDays(day, -weekdayMon(day));
}

export function startOfMonth(day: string) {
  return `${day.slice(0, 7)}-01`;
}

export function dayOf(isoOrDay: string): string {
  return isoOrDay.length === 10 ? isoOrDay : new Date(isoOrDay).toLocaleDateString("en-CA", { timeZone: TZ });
}

export function timeOf(iso: string): string {
  return new Date(iso).toLocaleTimeString("es-DO", { hour: "numeric", minute: "2-digit", timeZone: TZ });
}

export function localDayStartUtc(day: string): Date {
  return new Date(`${day}T00:00:00-04:00`);
}

export function formatDayLong(day: string) {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("es-DO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
}
