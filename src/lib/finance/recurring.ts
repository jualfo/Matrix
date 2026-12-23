/**
 * Fechas de los gastos recurrentes. Puro (sin base de datos) y con tests.
 * Las fechas son días locales «YYYY-MM-DD».
 */
export type Frequency = "weekly" | "biweekly" | "monthly" | "quarterly" | "yearly";

export const FREQUENCY_LABEL: Record<Frequency, string> = { weekly: "Cada semana", biweekly: "Cada 2 semanas", monthly: "Cada mes", quarterly: "Cada 3 meses", yearly: "Cada año" };

const pad = (n: number) => String(n).padStart(2, "0");
const parts = (d: string) => d.split("-").map(Number) as [number, number, number];
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const plusDays = (d: string, n: number) => {
  const [y, m, day] = parts(d);
  const t = new Date(Date.UTC(y, m - 1, day + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
};
/** Suma meses respetando el día de la fecha de inicio (31 → último día si el mes es más corto). */
const plusMonths = (d: string, n: number, anchorDay: number) => {
  const [y, m] = parts(d);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${ny}-${pad(nm)}-${pad(Math.min(anchorDay, daysIn(ny, nm)))}`;
};

/** La fecha que sigue a `current`, manteniendo el día de `start`. */
export function nextOccurrence(freq: Frequency, current: string, start: string): string {
  const anchorDay = parts(start)[2];
  switch (freq) {
    case "weekly":
      return plusDays(current, 7);
    case "biweekly":
      return plusDays(current, 14);
    case "monthly":
      return plusMonths(current, 1, anchorDay);
    case "quarterly":
      return plusMonths(current, 3, anchorDay);
    case "yearly":
      return plusMonths(current, 12, anchorDay);
  }
}

/**
 * Las fechas que hay que generar hoy: desde `nextDue` mientras caigan antes de hoy + anticipación
 * (y no pasen de `endDate`). Devuelve también la nueva `nextDue`. Con tope para no inundar si estuvo apagado mucho tiempo.
 */
export function dueToGenerate(r: { frequency: Frequency; startDate: string; nextDue: string; endDate: string | null; leadDays: number }, today: string, max = 24): { dates: string[]; nextDue: string } {
  const horizon = plusDays(today, Math.max(0, r.leadDays));
  const dates: string[] = [];
  let d = r.nextDue;
  while (d <= horizon && (!r.endDate || d <= r.endDate) && dates.length < max) {
    dates.push(d);
    d = nextOccurrence(r.frequency, d, r.startDate);
  }
  return { dates, nextDue: d };
}

/** Días hasta la fecha (negativo si ya venció). */
export function daysUntil(due: string, today: string): number {
  const [a, b, c] = parts(due);
  const [x, y, z] = parts(today);
  return Math.round((Date.UTC(a, b - 1, c) - Date.UTC(x, y - 1, z)) / 86_400_000);
}

/** «Vence hoy», «Vence mañana», «Vence en 5 días», «Venció hace 2 días». */
export function dueLabel(due: string, today: string): string {
  const n = daysUntil(due, today);
  if (n === 0) return "Vence hoy";
  if (n === 1) return "Vence mañana";
  if (n > 1) return `Vence en ${n} días`;
  return n === -1 ? "Venció ayer" : `Venció hace ${-n} días`;
}
