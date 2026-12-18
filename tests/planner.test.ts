import { describe, expect, it } from "vitest";
import { DEFAULT_PLAN, freeSlots, planWeek } from "@/lib/planner";

// Lunes 21-12-2026 08:00 en Santo Domingo = 12:00 UTC.
const now = Date.parse("2026-12-21T12:00:00Z");
const o = { ...DEFAULT_PLAN, now };
const at = (iso: string) => Date.parse(iso);

describe("planificador", () => {
  it("respeta el horario laboral, el almuerzo y lo ocupado", () => {
    const busy = [{ start: at("2026-12-21T14:00:00Z"), end: at("2026-12-21T15:00:00Z") }]; // 10–11 local
    const s = freeSlots(busy, { ...o, days: 1 });
    expect(s.map((x) => [new Date(x.start).toISOString().slice(11, 16), new Date(x.end).toISOString().slice(11, 16)])).toEqual([
      ["13:00", "14:00"],
      ["15:00", "16:00"],
      ["17:00", "22:00"],
    ]);
  });

  it("salta el fin de semana", () => {
    const fri = Date.parse("2026-12-25T21:00:00Z"); // viernes 17:00
    const s = freeSlots([], { ...o, now: fri, days: 2 });
    const days = [...new Set(s.map((x) => new Date(x.start - 4 * 3600_000).getUTCDay()))];
    expect(days).toEqual([5, 1, 2].slice(0, days.length));
  });

  it("ordena por fecha límite y prioridad y parte en bloques", () => {
    const { blocks, unscheduled } = planWeek(
      [
        { id: "b", title: "B", estimateHours: 2, dueDate: null, startDate: null, priority: "urgent" },
        { id: "a", title: "A", estimateHours: 4, dueDate: "2026-12-21", startDate: null, priority: "low" },
      ],
      [],
      { ...o, days: 1 },
    );
    expect(blocks[0].taskId).toBe("a");
    expect((blocks[0].end - blocks[0].start) / 3600_000).toBe(3);
    const hoursA = blocks.filter((b) => b.taskId === "a").reduce((n, b) => n + (b.end - b.start) / 3600_000, 0);
    expect(hoursA).toBe(4);
    expect(blocks.filter((b) => b.taskId === "b").length).toBeGreaterThan(0);
    expect(unscheduled).toEqual([]);
  });

  it("avisa lo que no cabe", () => {
    const { unscheduled } = planWeek([{ id: "x", title: "X", estimateHours: 20, dueDate: null, startDate: null, priority: "medium" }], [], { ...o, days: 1 });
    expect(unscheduled[0].hoursLeft).toBe(12.3);
  });
});
