import type { CalItem } from "@/lib/calendar";
import type { CalendarEvent, CalendarSource } from "@/components/arc/blocks/week-calendar/week-calendar-data";

/** Santo Domingo no cambia de hora: UTC-4 todo el año. */
export const CAL_TZ = "America/Santo_Domingo";
const OFFSET = "-04:00";

const DAY_MS = 86_400_000;
export const isoDay = (date: Date) => new Date(date.getTime() - 4 * 3_600_000).toISOString().slice(0, 10);
export const dayStart = (day: string) => new Date(`${day}T00:00:00${OFFSET}`);
export const shiftDay = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

const READ_ONLY: Record<"task" | "milestone" | "invoice", { id: string; label: string }> = {
  task: { id: "tareas", label: "Abrir la tarea" },
  milestone: { id: "hitos", label: "Abrir el proyecto" },
  invoice: { id: "cobros", label: "Abrir la factura" },
};

/** Los calendarios del tablero: Matrix, cada cuenta de Google y, en solo lectura, tareas, hitos y cobros. */
export function boardCalendars(google: { id: string; account: string }[]): CalendarSource[] {
  return [
    { id: "matrix", name: "Matrix", color: "violet", account: "Matrix" },
    ...google.map((g) => ({ id: `google:${g.id}`, name: g.account, color: "sky", account: "Google Calendar" })),
    { id: "tareas", name: "Tareas", color: "green", account: "Proyectos", readOnly: true },
    { id: "hitos", name: "Hitos", color: "orchid", account: "Proyectos", readOnly: true },
    { id: "cobros", name: "Cobros", color: "amber", account: "Facturación", readOnly: true },
  ];
}

/** Un elemento del calendario de Matrix como evento del tablero. Los de todo el día terminan a la medianoche siguiente. */
export function toBoardEvent(item: CalItem): CalendarEvent | null {
  const calendarId =
    item.source === "matrix" ? "matrix" : item.source === "google" ? `google:${item.id.split(":")[1]}` : READ_ONLY[item.source].id;
  let start: Date, end: Date;
  if (item.allDay) {
    const first = item.start.slice(0, 10);
    // Google y Matrix ya dan el final exclusivo; tareas, hitos y cobros son de un solo día.
    const after = item.source === "google" || item.source === "matrix" ? item.end.slice(0, 10) : shiftDay(first, 1);
    start = dayStart(first);
    end = dayStart(after > first ? after : shiftDay(first, 1));
  } else {
    start = new Date(item.start);
    end = new Date(item.end);
    if (!(end > start)) end = new Date(start.getTime() + 30 * 60_000);
  }
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  const link =
    item.source === "google"
      ? item.externalUrl && { href: item.externalUrl, hrefLabel: "Abrir en Google Calendar" }
      : item.source === "matrix"
        ? item.href && { href: item.href, hrefLabel: "Abrir el proyecto" }
        : item.href && { href: item.href, hrefLabel: READ_ONLY[item.source].label };
  return {
    id: item.id,
    title: item.title,
    start,
    end,
    calendarId,
    allDay: item.allDay,
    location: item.location ?? undefined,
    description: item.notes ?? undefined,
    ...(link || {}),
  };
}

/** Lo que el servidor necesita para guardar un evento del tablero. */
export function toSaveInput(event: CalendarEvent, itemId?: string) {
  return {
    itemId,
    calendarId: event.calendarId,
    title: event.title,
    allDay: Boolean(event.allDay),
    start: event.allDay ? isoDay(event.start) : event.start.toISOString(),
    end: event.allDay ? isoDay(event.end) : event.end.toISOString(),
    location: event.location ?? "",
    description: event.description ?? "",
  };
}
