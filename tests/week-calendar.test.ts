import { describe, expect, it } from "vitest";
import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import type { CalItem } from "@/lib/calendar";
import { boardCalendars, isoDay, shiftDay, toBoardEvent, toSaveInput } from "@/lib/calendar-board";
import { CalendarBoard } from "@/components/arc/blocks/week-calendar/calendar-board";

const base = { color: "#000", title: "X" } as const;

describe("calendario semanal: datos", () => {
  it("calendarios: Matrix, cada Google y los de solo lectura", () => {
    const c = boardCalendars([{ id: "i1", account: "yo@gmail.com" }]);
    expect(c.map((x) => x.id)).toEqual(["matrix", "google:i1", "tareas", "hitos", "cobros"]);
    expect(c.filter((x) => x.readOnly).map((x) => x.name)).toEqual(["Tareas", "Hitos", "Cobros"]);
  });

  it("evento de Matrix con hora conserva el instante", () => {
    const e = toBoardEvent({ ...base, id: "m:a", source: "matrix", start: "2026-12-21T13:00:00.000Z", end: "2026-12-21T14:30:00.000Z", allDay: false, href: "/proyectos/web" } as CalItem)!;
    expect(e.calendarId).toBe("matrix");
    expect(e.start.toISOString()).toBe("2026-12-21T13:00:00.000Z");
    expect(e.href).toBe("/proyectos/web");
  });

  it("todo el día: termina a la medianoche siguiente en Santo Domingo", () => {
    const task = toBoardEvent({ ...base, id: "t:1", source: "task", start: "2026-12-22", end: "2026-12-22", allDay: true, href: "/proyectos/web/tareas?t=1" } as CalItem)!;
    expect(task.calendarId).toBe("tareas");
    expect(task.start.toISOString()).toBe("2026-12-22T04:00:00.000Z");
    expect(task.end.toISOString()).toBe("2026-12-23T04:00:00.000Z");
    expect(task.hrefLabel).toBe("Abrir la tarea");
    const google = toBoardEvent({ ...base, id: "g:i1:ev", source: "google", start: "2026-12-22", end: "2026-12-24", allDay: true, externalUrl: "https://calendar.google.com/x" } as CalItem)!;
    expect(google.calendarId).toBe("google:i1");
    expect(isoDay(google.end)).toBe("2026-12-24");
    expect(google.hrefLabel).toBe("Abrir en Google Calendar");
  });

  it("al guardar, todo el día viaja como días y con hora como instantes", () => {
    const allDay = toBoardEvent({ ...base, id: "m:b", source: "matrix", start: "2026-12-22", end: "2026-12-23", allDay: true } as CalItem)!;
    expect(toSaveInput(allDay, "m:b")).toMatchObject({ itemId: "m:b", calendarId: "matrix", allDay: true, start: "2026-12-22", end: "2026-12-23" });
    const timed = { id: "tmp", title: "Llamada", calendarId: "google:i1", start: new Date("2026-12-21T13:00:00Z"), end: new Date("2026-12-21T13:30:00Z") };
    expect(toSaveInput(timed)).toMatchObject({ itemId: undefined, allDay: false, start: "2026-12-21T13:00:00.000Z", location: "", description: "" });
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("calendario semanal: bloque", () => {
  it("se pinta en español, sin datos de muestra", () => {
    const out = html(
      h(CalendarBoard, {
        events: [],
        calendars: boardCalendars([]),
        defaultDate: new Date("2026-12-21T16:00:00Z"),
        timeZone: "America/Santo_Domingo",
        locale: "es-DO",
      }),
    );
    expect(out).toContain("Nuevo evento");
    expect(out).toContain("Hoy");
    expect(out).toMatch(/diciembre/i);
    expect(out).not.toMatch(/Northwind|Emma|New event|Today<|Untitled/);
  });
});
