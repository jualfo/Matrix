import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ALERT_EVENTS, DEFAULT_ALERT_ROUTING, alertRoutingSchema, deliveryFor, normalizeRouting } from "@/lib/alert-routing";
import { NotificationPreferences } from "@/components/arc/blocks/notification-preferences/notification-preferences";
import { categories, channels, type Routing } from "@/components/arc/blocks/notification-preferences/notification-preferences-data";
import { PasswordPanel, SessionsPanel } from "@/components/arc/blocks/security-settings/security-settings";
import { TwoFactorSetup } from "@/components/arc/blocks/two-factor-setup/two-factor-setup";

describe("enrutado de alertas", () => {
  it("los ajustes de fábrica respetan lo que hacía `notify`", () => {
    expect(deliveryFor(DEFAULT_ALERT_ROUTING, "monitor.down")).toEqual({ inApp: true, email: true, webhook: true });
    expect(deliveryFor(DEFAULT_ALERT_ROUTING, "booking.new")).toEqual({ inApp: true, email: false, webhook: false });
    expect(deliveryFor(DEFAULT_ALERT_ROUTING, undefined, true)).toEqual({ inApp: true, email: true, webhook: true });
    expect(deliveryFor(DEFAULT_ALERT_ROUTING, undefined)).toEqual({ inApp: true, email: false, webhook: false });
  });

  it("silenciar un evento no envía nada", () => {
    const s = { ...DEFAULT_ALERT_ROUTING, muted: ["monitor.up" as const] };
    expect(deliveryFor(s, "monitor.up")).toEqual({ inApp: false, email: false, webhook: false });
  });

  it("completa valores guardados incompletos y descarta basura", () => {
    const r = normalizeRouting({ routing: { "market.price": { inApp: false, email: true, webhook: false }, "x.y": {} }, muted: ["dns.changed", "nope"] });
    expect(r.routing["market.price"]).toEqual({ inApp: false, email: true, webhook: false });
    expect(r.routing["monitor.down"]).toEqual(DEFAULT_ALERT_ROUTING.routing["monitor.down"]);
    expect(r.muted).toEqual(["dns.changed"]);
    expect(() => alertRoutingSchema.parse(r)).not.toThrow();
  });

  it("el bloque tiene una fila por cada evento que emite Matrix", () => {
    const ids = categories.flatMap((c) => c.events.map((e) => e.id)).sort();
    expect(ids).toEqual([...ALERT_EVENTS].sort());
    expect(channels.map((c) => c.id)).toEqual(["inApp", "email", "webhook"]);
  });

  it("pinta la matriz en español sin Slack ni proyectos de muestra", () => {
    const out = html(h(NotificationPreferences, { embedded: true, categories, channels, routing: DEFAULT_ALERT_ROUTING.routing as unknown as Routing, muted: [], projects: [], overrides: {} }));
    expect(out).toContain("Un monitor se cae");
    expect(out).toContain("Webhook");
    expect(out).not.toMatch(/Slack|Project overrides|Northwind/);
  });
});

describe("seguridad y 2FA", () => {
  it("contraseña y sesiones en español", () => {
    const pw = html(h(PasswordPanel, { hasPassword: false, changedLabel: "Sin contraseña", otherSessions: 1, onChangePassword: async () => ({ ok: true as const, signedOut: 0 }) }));
    expect(pw).toContain("Crear contraseña");
    const ss = html(h(SessionsPanel, {
      sessions: [
        { id: "a", device: "Chrome en macOS", client: "2FA verificado", place: "1.2.3.4", seen: "Activa ahora", kind: "laptop", current: true },
        { id: "b", device: "Safari en iOS", client: "2FA verificado", place: "5.6.7.8", seen: "Activa hace 2 h", kind: "phone" },
      ],
      onRevoke: async () => {},
      onSignOutOthers: async () => {},
    }));
    expect(ss).toContain("Este dispositivo");
    expect(ss).toContain("Cerrar las otras sesiones");
  });

  it("el alta de 2FA usa la clave y los códigos de Matrix", () => {
    const out = html(h(TwoFactorSetup, { issuer: "Matrix", account: "yo@ejemplo.com", secret: "JBSWY3DPEHPK3PXP", backupCodes: ["abcd-efgh-jk"], verifyCode: async () => true }));
    expect(out).toContain("Escanea el código QR");
    expect(out).toContain("JBSW Y3DP EHPK 3PXP");
    expect(out).not.toMatch(/Northwind|Step \d/);
  });
});
