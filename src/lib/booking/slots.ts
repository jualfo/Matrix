import "server-only";
import { and, eq, gte, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import type { BookingType } from "@/db/schema";
import { googleBusy } from "@/lib/calendar";
import { addDays, todayLocal, weekdayMon } from "@/lib/dates";

/** República Dominicana: UTC−4 todo el año. */
const OFFSET = "-04:00";
const at = (day: string, hhmm: string) => Date.parse(`${day}T${hhmm}:00${OFFSET}`);

export type Interval = { start: number; end: number };

export async function busyFor(type: BookingType, from: Date, to: Date): Promise<Interval[]> {
  const d = db();
  const [matrix, booked, google] = await Promise.all([
    d
      .select({ s: schema.events.startsAt, e: schema.events.endsAt, allDay: schema.events.allDay })
      .from(schema.events)
      .where(and(eq(schema.events.ownerId, type.ownerId), lte(schema.events.startsAt, to), gte(schema.events.endsAt, from))),
    d
      .select({ s: schema.bookings.startsAt, e: schema.bookings.endsAt })
      .from(schema.bookings)
      .where(and(eq(schema.bookings.status, "confirmed"), lte(schema.bookings.startsAt, to), gte(schema.bookings.endsAt, from))),
    type.integrationId ? googleBusy(type.integrationId, from, to).catch(() => null) : Promise.resolve([]),
  ]);
  if (google === null) throw new Error("No se pudo leer el calendario. Intenta de nuevo en un momento.");
  return [...matrix.filter((m) => !m.allDay).map((m) => ({ start: m.s.getTime(), end: m.e.getTime() })), ...booked.map((b) => ({ start: b.s.getTime(), end: b.e.getTime() })), ...google];
}

/** Huecos libres agrupados por día local (YYYY-MM-DD → ISO de inicio). */
export async function freeSlots(type: BookingType, now = new Date()): Promise<Record<string, string[]>> {
  const today = todayLocal(now);
  const earliest = now.getTime() + type.minNoticeHours * 3600000;
  const lastDay = addDays(today, type.maxDaysAhead);
  const busy = await busyFor(type, new Date(at(today, "00:00")), new Date(at(lastDay, "23:59")));
  const dur = type.durationMin * 60000;
  const buf = type.bufferMin * 60000;
  const step = Math.min(type.durationMin, 30) * 60000;
  const out: Record<string, string[]> = {};
  for (let day = today; day <= lastDay; day = addDays(day, 1)) {
    const wd = weekdayMon(day);
    for (const w of type.availability.filter((a) => a.day === wd)) {
      const end = at(day, w.end);
      for (let s = at(day, w.start); s + dur <= end; s += step) {
        if (s < earliest) continue;
        const e = s + dur;
        if (busy.some((b) => s < b.end + buf && e > b.start - buf)) continue;
        (out[day] ??= []).push(new Date(s).toISOString());
      }
    }
  }
  return out;
}

export async function isFree(type: BookingType, start: Date) {
  const day = todayLocal(start);
  const slots = await freeSlots(type);
  return (slots[day] ?? []).includes(start.toISOString());
}
