/**
 * Planificador: reparte las horas estimadas de las tareas abiertas en los huecos libres del calendario.
 * Puro (sin BD ni red) para poder probarlo. Horas en la zona de Santo Domingo (UTC-4, sin horario de verano).
 */
export type PlanTask = { id: string; title: string; estimateHours: number; dueDate: string | null; startDate: string | null; priority: "low" | "medium" | "high" | "urgent" };
export type Busy = { start: number; end: number };
export type Block = { taskId: string; start: number; end: number; late: boolean };
export type PlanOptions = {
  now: number;
  days: number;
  workStart: number;
  workEnd: number;
  /** Pausa del almuerzo [inicio, fin) en horas locales, o null. */
  lunch: [number, number] | null;
  workDays: number[];
  /** Bloque máximo seguido de una misma tarea (horas). */
  maxBlock: number;
  /** Bloque mínimo que vale la pena reservar (horas). */
  minBlock: number;
  offsetHours: number;
};

export const DEFAULT_PLAN: Omit<PlanOptions, "now"> = { days: 5, workStart: 9, workEnd: 18, lunch: [12, 13], workDays: [1, 2, 3, 4, 5], maxBlock: 3, minBlock: 0.5, offsetHours: -4 };

const H = 3_600_000;
const RANK = { urgent: 0, high: 1, medium: 2, low: 3 } as const;

/** Medianoche local (en ms UTC) del día que contiene `t`. */
function localMidnight(t: number, offset: number) {
  const local = t + offset * H;
  return local - (((local % 86_400_000) + 86_400_000) % 86_400_000) - offset * H;
}
/** "2026-12-21" → ms del final de ese día local. */
function endOfLocalDay(date: string, offset: number) {
  return Date.parse(`${date}T23:59:59Z`) - offset * H;
}
function startOfLocalDay(date: string, offset: number) {
  return Date.parse(`${date}T00:00:00Z`) - offset * H;
}

/** Huecos libres dentro del horario laboral de los próximos días. */
export function freeSlots(busy: Busy[], o: PlanOptions): Busy[] {
  const slots: Busy[] = [];
  const first = localMidnight(o.now, o.offsetHours);
  let day = 0;
  let added = 0;
  while (added < o.days && day < o.days * 3) {
    const d0 = first + day * 86_400_000;
    day++;
    const weekday = new Date(d0 + o.offsetHours * H + 12 * H).getUTCDay();
    if (!o.workDays.includes(weekday)) continue;
    added++;
    const ranges: [number, number][] = o.lunch
      ? [
          [o.workStart, o.lunch[0]],
          [o.lunch[1], o.workEnd],
        ]
      : [[o.workStart, o.workEnd]];
    for (const [a, b] of ranges) {
      let s = Math.max(d0 + a * H, o.now);
      const e = d0 + b * H;
      // Empieza en el siguiente cuarto de hora.
      s = Math.ceil(s / (H / 4)) * (H / 4);
      if (e - s <= 0) continue;
      // Resta lo ocupado.
      let pieces: Busy[] = [{ start: s, end: e }];
      for (const bz of busy) {
        pieces = pieces.flatMap((p) => {
          if (bz.end <= p.start || bz.start >= p.end) return [p];
          const out: Busy[] = [];
          if (bz.start > p.start) out.push({ start: p.start, end: bz.start });
          if (bz.end < p.end) out.push({ start: bz.end, end: p.end });
          return out;
        });
      }
      slots.push(...pieces.filter((p) => p.end - p.start >= o.minBlock * H));
    }
  }
  return slots.sort((a, b) => a.start - b.start);
}

export function planWeek(tasks: PlanTask[], busy: Busy[], o: PlanOptions): { blocks: Block[]; unscheduled: { taskId: string; hoursLeft: number }[] } {
  const slots = freeSlots(busy, o);
  const ordered = [...tasks]
    .filter((t) => t.estimateHours > 0)
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || RANK[a.priority] - RANK[b.priority] || a.title.localeCompare(b.title));
  const blocks: Block[] = [];
  const unscheduled: { taskId: string; hoursLeft: number }[] = [];
  for (const t of ordered) {
    let left = t.estimateHours * H;
    const notBefore = t.startDate ? startOfLocalDay(t.startDate, o.offsetHours) : 0;
    for (const slot of slots) {
      if (left <= 0) break;
      if (slot.end <= notBefore) continue;
      const from = Math.max(slot.start, notBefore);
      let s = from;
      while (left > 0 && slot.end - s >= Math.min(o.minBlock * H, left)) {
        const len = Math.min(left, o.maxBlock * H, slot.end - s);
        if (len < o.minBlock * H && len < left) break;
        blocks.push({ taskId: t.id, start: s, end: s + len, late: !!t.dueDate && s + len > endOfLocalDay(t.dueDate, o.offsetHours) });
        left -= len;
        // Entre dos bloques seguidos de la misma tarea, 15 minutos de pausa.
        s += len + (left > 0 ? H / 4 : 0);
      }
      // Lo usado deja de estar libre (si el bloque empezó tras un hueco previo, ese hueco sigue libre).
      if (s > from) {
        s = Math.min(s, slot.end);
        if (from > slot.start) slots.push({ start: slot.start, end: from });
        slot.start = s;
      }
    }
    if (left > 0) unscheduled.push({ taskId: t.id, hoursLeft: Math.round((left / H) * 10) / 10 });
  }
  return { blocks: blocks.sort((a, b) => a.start - b.start), unscheduled };
}
