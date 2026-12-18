import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { expect, it } from "vitest";
import { PasswordField } from "@/components/arc/password-field/password-field";
import { MonthChart } from "@/components/finance/month-chart";
import { UptimeBar } from "@/components/infra/status-dot";
import { Switch } from "@/components/ui/switch";

it("oculta los secretos inicialmente y conserva el nombre del campo", () => {
  const field = html(h(PasswordField, { label: "Contraseña", name: "secret", required: true }));
  expect(field).toContain('type="password"');
  expect(field).toContain('name="secret"');
  expect(field).toContain("Mostrar secreto");
});

it("presenta pérdidas y meses ordenados sin perder centavos", () => {
  const view = html(h(MonthChart, { data: [
    { month: "2026-01", income: 10, expense: 0 },
    { month: "2026-02", income: 1, expense: 4.25 },
  ] }));
  const body = view.split("<tbody>")[1];
  expect(body.indexOf("2026-02")).toBeLessThan(body.indexOf("2026-01"));
  expect(body).toMatch(/-[^<]*3[.,]25/);
  expect(view).not.toContain("NaN");
});

it("distingue falta de datos de una caída del monitor", () => {
  expect(html(h(UptimeBar, { checks: [] }))).toContain("Sin comprobaciones");
  const checks = [true, false].map(ok => ({ ok, createdAt: new Date(), latencyMs: 12, error: null }));
  expect(html(h(UptimeBar, { checks }))).toContain("50.0 %");
});

it("mantiene el estado accesible del interruptor", () => {
  expect(html(h(Switch, { checked: true, "aria-label": "Avisos" }))).toContain('aria-checked="true"');
});
