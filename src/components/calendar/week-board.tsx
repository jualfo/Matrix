"use client";
import { useMemo, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { CalendarBoard } from "@/components/arc/blocks/week-calendar/calendar-board";
import type { CalendarChrome } from "@/components/arc/blocks/week-calendar/calendar-board";
import type { CalendarEvent } from "@/components/arc/blocks/week-calendar/week-calendar-data";
import type { CalItem } from "@/lib/calendar";
import { CAL_TZ, boardCalendars, dayStart, shiftDay, toBoardEvent, toSaveInput } from "@/lib/calendar-board";
import { deleteCalendarItem, loadCalendarRange, saveBoardEvent } from "@/lib/actions/calendar";

const toEvents = (items: CalItem[]) => items.map(toBoardEvent).filter((e): e is CalendarEvent => e !== null);
const epochDay = (day: number) => new Date(day * 86_400_000).toISOString().slice(0, 10);

/**
 * Vista semanal del Calendario con el bloque Pro «Week calendar»: arrastrar para crear, mover y estirar,
 * con eventos de Matrix y de Google Calendar, y tareas, hitos y cobros de solo lectura.
 */
export function WeekBoard({
  items,
  range,
  anchor,
  google,
  errors: initialErrors,
}: {
  items: CalItem[];
  /** Días cargados: [desde, hasta). */
  range: { from: string; to: string };
  anchor: string;
  google: { id: string; account: string }[];
  errors: string[];
}) {
  const router = useRouter();
  const calendars = useMemo(() => boardCalendars(google), [google]);
  const [events, setEvents] = useState(() => toEvents(items));
  const [loaded, setLoaded] = useState(range);
  const [notice, setNotice] = useState(initialErrors.join(" · "));
  const loading = useRef(false);
  /** Eventos recién creados cuyo id real aún no llega. */
  const pending = useRef(new Map<string, Promise<string | null>>());

  const realId = async (id: string) => (pending.current.has(id) ? await pending.current.get(id)! : id);
  const fail = (message: string) => {
    setNotice(message);
    router.refresh();
  };

  async function loadAround(days: number[]) {
    if (!days.length || loading.current) return;
    const first = epochDay(days[0]), last = epochDay(days[days.length - 1]);
    if (first >= loaded.from && last < loaded.to) return;
    loading.current = true;
    const from = shiftDay(first, -28), to = shiftDay(first, 56);
    try {
      const { items: more, errors } = await loadCalendarRange(from, to);
      const fresh = toEvents(more);
      const ids = new Set(fresh.map((e) => e.id));
      setEvents((list) => [...list.filter((e) => !ids.has(e.id) && (e.end <= dayStart(from) || e.start >= dayStart(to) || pending.current.has(e.id))), ...fresh]);
      setLoaded({ from: from < loaded.from ? from : loaded.from, to: to > loaded.to ? to : loaded.to });
      if (errors.length) setNotice(errors.join(" · "));
    } catch {
      setNotice("No se pudieron cargar esos días.");
    } finally {
      loading.current = false;
    }
  }

  function onCreate(event: CalendarEvent) {
    const job = saveBoardEvent(toSaveInput(event)).then((res) => {
      pending.current.delete(event.id);
      if ("error" in res) {
        setEvents((list) => list.filter((e) => e.id !== event.id));
        fail(res.error);
        return null;
      }
      setEvents((list) => list.map((e) => (e.id === event.id ? { ...e, id: res.id } : e)));
      setNotice("");
      return res.id;
    });
    pending.current.set(event.id, job);
  }

  async function onUpdate(next: CalendarEvent, previous: CalendarEvent) {
    const id = await realId(previous.id);
    if (!id) return;
    const res = await saveBoardEvent(toSaveInput(next, id));
    if ("error" in res) {
      setEvents((list) => list.map((e) => (e.id === next.id || e.id === id ? { ...previous, id } : e)));
      fail(res.error);
      return;
    }
    if (res.id !== id) setEvents((list) => list.map((e) => (e.id === id || e.id === next.id ? { ...e, id: res.id } : e)));
    setNotice("");
  }

  async function onDelete(event: CalendarEvent) {
    const id = await realId(event.id);
    if (!id) return;
    const res = await deleteCalendarItem(id);
    if (res.error) {
      setEvents((list) => (list.some((e) => e.id === event.id) ? list : [...list, { ...event, id }]));
      fail(res.error);
    }
  }

  return (
    <div className="grid gap-2">
      {notice && (
        <p role="alert" className="text-xs text-destructive">
          {notice}
        </p>
      )}
      <div style={{ "--calendar-height": "max(30rem, calc(100dvh - 19rem))" } as CSSProperties}>
        <CalendarBoard
          events={events}
          onEventsChange={setEvents}
          onCreate={onCreate}
          onUpdate={(next, previous) => void onUpdate(next, previous)}
          onDelete={(event) => void onDelete(event)}
          calendars={calendars}
          defaultDate={dayStart(anchor)}
          weekStartsOn={1}
          startHour={0}
          endHour={24}
          timeZone={CAL_TZ}
          locale="es-DO"
          onChromeChange={(chrome: CalendarChrome) => void loadAround(chrome.days)}
        />
      </div>
    </div>
  );
}
