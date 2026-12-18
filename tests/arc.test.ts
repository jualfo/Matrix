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

import { UserMenu } from "@/components/arc/user-menu/user-menu";
import { TerminalDemo } from "@/components/infra/terminal-demo";

it("presenta el nombre solo cuando se amplía la barra", () => {
  const user = { name: "Demo Matrix", email: "demo@example.com" };
  const compact = html(h(UserMenu, { user }));
  expect(compact).toContain('aria-label="Tu cuenta, Demo Matrix"');
  expect(compact).not.toContain(">Demo Matrix<");
  expect(html(h(UserMenu, { user, showName: true }))).toContain(">Demo Matrix<");
});

it("distingue la simulación de una conexión SSH", () => {
  const view = html(h(TerminalDemo));
  expect(view).toContain("Simulación");
  expect(view).toContain("Copiar comandos");
  expect(view).not.toContain("Conectar");
});

it("conserva las 90 comprobaciones del historial con barras flexibles", () => {
  const checks = Array.from({ length: 90 }, (_, i) => ({
    ok: i % 3 !== 0, createdAt: new Date(), latencyMs: 20, error: null,
  }));
  const view = html(h(UptimeBar, { checks }));
  expect(view.match(/min-w-0 flex-1/g)).toHaveLength(90);
  expect(view).toContain("66.7 %");
});

import { TokenInput } from "@/components/ui/otp";
import { parsePhoneNumber } from "@/components/arc/phone-input/phone-input";
import { EventPeriod } from "@/components/ui/period";
import { ColorField } from "@/components/ui/color";

it("conserva ceros iniciales y el autocompletado de OTP", () => {
  const view = html(h(TokenInput, { value: "012345" }));
  expect(view).toContain('name="code" value="012345"');
  expect(view.match(/inputMode="numeric"/gi)).toHaveLength(6);
  expect(view).toContain("one-time-code");
});

it.each(["809", "829", "849"])("identifica el prefijo dominicano %s", area => {
  expect(parsePhoneNumber("+1" + area + "5550123")?.country.iso).toBe("DO");
});

it("mantiene fechas locales aunque cambie el año", () => {
  const view = html(h(EventPeriod, { start: "2026-12-31", end: "2027-01-01" }));
  expect(view).toContain('name="day" value="2026-12-31"');
  expect(view).toContain('name="endDay" value="2027-01-01"');
});

it("envía el color inicial del proyecto como RGB hexadecimal", () => {
  expect(html(h(ColorField, { initial: "#abcdef" }))).toContain('name="color" value="#abcdef"');
});
