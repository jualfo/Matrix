"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MonthCalendar } from "@/components/arc/blocks/month-calendar/month-calendar";
import type { CalendarEvent, CalendarSource } from "@/components/arc/blocks/month-calendar/month-calendar-data";
import type { CalItem } from "@/lib/calendar";
import { shiftDay } from "@/lib/calendar-board";
import { deleteCalendarItem, saveBoardEvent } from "@/lib/actions/calendar";

const OFFSET = "-04:00";
/** Fecha y hora locales (Santo Domingo, UTC-4) de un instante ISO. */
const local = (iso: string) => new Date(Date.parse(iso) - 4 * 3_600_000).toISOString();
const READ_ONLY = { task: "tareas", milestone: "hitos", invoice: "cobros" } as const;

function toMonthEvent(it: CalItem): CalendarEvent {
  const calendarId = it.source === "matrix" ? "matrix" : it.source === "google" ? `google:${it.id.split(":")[1]}` : READ_ONLY[it.source];
  if (it.allDay) {
    const start = it.start.slice(0, 10);
    // Google y Matrix dan el final exclusivo; el mes lo quiere inclusivo.
    let end = it.end.slice(0, 10);
    if ((it.source === "google" || it.source === "matrix") && end > start) end = shiftDay(end, -1);
    return { id: it.id, title: it.title, calendarId, start, end: end > start ? end : undefined, location: it.location ?? undefined, notes: it.notes ?? undefined };
  }
  const s = local(it.start);
  const e = local(it.end);
  return {
    id: it.id,
    title: it.title,
    calendarId,
    start: s.slice(0, 10),
    end: e.slice(0, 10) > s.slice(0, 10) ? e.slice(0, 10) : undefined,
    time: s.slice(11, 16),
    endTime: e.slice(11, 16),
    location: it.location ?? undefined,
    notes: it.notes ?? undefined,
  };
}

function toSave(e: CalendarEvent, itemId?: string) {
  const last = e.end ?? e.start;
  if (!e.time) return { itemId, calendarId: e.calendarId, title: e.title, allDay: true, start: e.start, end: shiftDay(last, 1), location: e.location ?? "", description: e.notes ?? "" };
  const start = new Date(`${e.start}T${e.time}:00${OFFSET}`);
  let end = new Date(`${last}T${e.endTime ?? e.time}:00${OFFSET}`);
  if (!(end > start)) end = new Date(start.getTime() + 3_600_000);
  return { itemId, calendarId: e.calendarId, title: e.title, allDay: false, start: start.toISOString(), end: end.toISOString(), location: e.location ?? "", description: e.notes ?? "" };
}

/** Vista de mes del Calendario con el bloque Pro «Month calendar». */
export function MonthBoard({ items, anchor, today, google, user }: { items: CalItem[]; anchor: string; today: string; google: { id: string; account: string }[]; user: { id: string; name: string; email: string; image: string | null } }) {
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const calendars = useMemo<CalendarSource[]>(
    () => [
      { id: "matrix", name: "Matrix", color: "var(--tone-violet)" },
      ...google.map((g) => ({ id: `google:${g.id}`, name: g.account, color: "var(--tone-sky)" })),
      { id: "tareas", name: "Tareas", color: "var(--tone-teal)" },
      { id: "hitos", name: "Hitos", color: "var(--tone-rose)" },
      { id: "cobros", name: "Cobros", color: "var(--tone-amber)" },
    ],
    [google],
  );
  const events = useMemo(() => items.map(toMonthEvent), [items]);
  const fail = (m: string) => {
    setNotice(m);
    router.refresh();
  };

  return (
    <div className="grid gap-2">
      {notice && (
        <p role="alert" className="text-xs text-destructive">
          {notice}
        </p>
      )}
      <div className="h-[calc(100dvh-12.5rem)] min-h-[520px]">
      <MonthCalendar
        key={anchor.slice(0, 7)}
        events={events}
        calendars={calendars}
        people={[{ id: user.id, name: user.name, email: user.email, avatar: user.image ?? undefined }]}
        userId={user.id}
        today={today}
        defaultMonth={anchor.slice(0, 7)}
        onMonthChange={(m) => router.replace(`/calendario?vista=mes&fecha=${m}-01`, { scroll: false })}
        weekStartsOn={1}
        locale="es-DO"
        onEventCreate={async (e) => {
          if (!e.calendarId.startsWith("google:") && e.calendarId !== "matrix") return fail("Ese calendario es de solo lectura.");
          const r = await saveBoardEvent(toSave(e));
          if ("error" in r) fail(r.error);
          else router.refresh();
        }}
        onEventChange={(e) => {
          void saveBoardEvent(toSave(e, e.id)).then((r) => ("error" in r ? fail(r.error) : setNotice("")));
        }}
        onEventDelete={async (e) => {
          const r = await deleteCalendarItem(e.id);
          if (r.error) fail(r.error);
        }}
      />
      </div>
    </div>
  );
}
