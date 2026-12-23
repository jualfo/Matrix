import { describe, expect, it } from "vitest";
import { daysUntil, dueLabel, dueToGenerate, nextOccurrence } from "@/lib/finance/recurring";

describe("nextOccurrence", () => {
  it("mensual mantiene el día y ajusta meses cortos", () => {
    expect(nextOccurrence("monthly", "2026-01-31", "2026-01-31")).toBe("2026-02-28");
    expect(nextOccurrence("monthly", "2026-02-28", "2026-01-31")).toBe("2026-03-31");
    expect(nextOccurrence("monthly", "2026-12-15", "2026-01-15")).toBe("2027-01-15");
  });
  it("semanal, quincenal, trimestral y anual", () => {
    expect(nextOccurrence("weekly", "2026-12-28", "2026-12-28")).toBe("2027-01-04");
    expect(nextOccurrence("biweekly", "2026-12-28", "2026-12-28")).toBe("2027-01-11");
    expect(nextOccurrence("quarterly", "2026-11-30", "2026-08-30")).toBe("2027-02-28");
    expect(nextOccurrence("yearly", "2028-02-29", "2028-02-29")).toBe("2029-02-28");
  });
});

describe("dueToGenerate", () => {
  const base = { frequency: "monthly" as const, startDate: "2026-12-05", nextDue: "2026-12-05", endDate: null, leadDays: 5 };
  it("genera lo vencido y lo que vence dentro de la anticipación", () => {
    expect(dueToGenerate(base, "2026-12-01")).toEqual({ dates: ["2026-12-05"], nextDue: "2027-01-05" });
    expect(dueToGenerate(base, "2026-11-20")).toEqual({ dates: [], nextDue: "2026-12-05" });
    expect(dueToGenerate(base, "2027-02-10").dates).toEqual(["2026-12-05", "2027-01-05", "2027-02-05"]);
  });
  it("respeta la fecha final y el tope", () => {
    expect(dueToGenerate({ ...base, endDate: "2027-01-05" }, "2027-06-01").dates).toEqual(["2026-12-05", "2027-01-05"]);
    expect(dueToGenerate({ ...base, frequency: "weekly" }, "2028-12-01", 10).dates).toHaveLength(10);
  });
});

describe("dueLabel", () => {
  it("cuenta días", () => {
    expect(daysUntil("2026-12-25", "2026-12-23")).toBe(2);
    expect(dueLabel("2026-12-23", "2026-12-23")).toBe("Vence hoy");
    expect(dueLabel("2026-12-24", "2026-12-23")).toBe("Vence mañana");
    expect(dueLabel("2026-12-20", "2026-12-23")).toBe("Venció hace 3 días");
  });
});
