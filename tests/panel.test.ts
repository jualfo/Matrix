import { it, expect } from "vitest";
import { defaults, moveWidget, panelSchema } from "../src/lib/panel";
import { monthPlan } from "../src/lib/month-plan";

it("reordena sin modificar la configuración original y respeta los límites", () => {
  expect(moveWidget(defaults.order, 0, 1)[0]).toBe("links");
  expect(moveWidget(defaults.order, 0, -1)).toEqual(defaults.order);
  expect(defaults.order[0]).toBe("stats");
});
it("rechaza duplicados y paneles completamente ocultos", () => {
  expect(panelSchema.safeParse(defaults).success).toBe(true);
  for (const patch of [{ order: defaults.order.map(() => "stats") }, { hidden: defaults.order }, { shortcuts:["ia","ia"] }])
    expect(panelSchema.safeParse({ ...defaults, ...patch }).success).toBe(false);
});
it("proyecta gastos con días naturales y señala el exceso", () => {
  expect(monthPlan("2024-02-10", 1000, 800)).toEqual({ day:10, days:29, estimate:2900, remaining:-200 });
  expect(monthPlan("2026-02-28", 300, 500).estimate).toBe(300);
});
