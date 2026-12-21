import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { SettingsCommand } from "@/components/arc/blocks/settings-command/settings-command";
import { settingDefinitions, settingsSections } from "@/components/arc/blocks/settings-command/settings-command-data";
import { defaults } from "@/lib/panel";
import { toFlat, toPatch, type SettingsSnapshot } from "@/lib/settings-center";

const snap: SettingsSnapshot = {
  name: "Julio",
  timezone: "America/Santo_Domingo",
  theme: "dark",
  panel: { ...defaults, hidden: ["agenda"] },
  billing: { razonSocial: "JJ SRL", nombreComercial: "", rnc: "", correo: "", telefono: "", website: "", firmaNombre: "", dueDays: 15, ecfEnvironment: "TesteCF", sello: true },
};

describe("centro de ajustes", () => {
  it("aplana los valores guardados con un id por ajuste definido", () => {
    const flat = toFlat(snap);
    expect(flat["widget.agenda"]).toBe(false);
    expect(flat["widget.stats"]).toBe(true);
    expect(flat.density).toBe("normal");
    expect(flat["billing.dueDays"]).toBe("15");
    for (const def of settingDefinitions.filter((d) => d.kind !== "custom")) expect(flat, def.id).toHaveProperty([def.id]);
  });

  it("sin permiso de facturación no expone datos del emisor", () => {
    expect(Object.keys(toFlat({ ...snap, billing: null })).some((k) => k.startsWith("billing."))).toBe(false);
  });

  it("agrupa solo lo que cambió y respeta el resto del panel", () => {
    const flat = { ...toFlat(snap), theme: "light", "widget.agenda": true, "widget.links": false, accent: "azul" };
    const patch = toPatch(flat, ["theme", "widget.agenda", "widget.links", "accent"], snap.panel);
    expect(patch.theme).toBe("light");
    expect(patch.profile).toBeUndefined();
    expect(patch.billing).toBeUndefined();
    expect(patch.panel?.hidden).toEqual(["links"]);
    expect(patch.panel?.accent).toBe("azul");
    expect(patch.panel?.order).toEqual(snap.panel.order);
  });

  it("valida RNC, correo y plazos de facturación", () => {
    const flat = toFlat(snap);
    expect(() => toPatch({ ...flat, "billing.rnc": "123" }, ["billing.rnc"])).toThrow(ZodError);
    expect(() => toPatch({ ...flat, "billing.correo": "no-es-correo" }, ["billing.correo"])).toThrow(ZodError);
    expect(() => toPatch({ ...flat, "billing.dueDays": "9" }, ["billing.dueDays"])).toThrow(ZodError);
    expect(toPatch({ ...flat, "billing.dueDays": "30", "billing.sello": false }, ["billing.dueDays", "billing.sello"]).billing).toEqual({ dueDays: 30, sello: false });
  });

  it("rechaza ids desconocidos y no deja Inicio vacío", () => {
    const flat = toFlat(snap);
    expect(() => toPatch({ ...flat, role: "owner" }, ["role"])).toThrow(ZodError);
    const allOff = Object.fromEntries(Object.keys(flat).filter((k) => k.startsWith("widget.")).map((k) => [k, false]));
    expect(() => toPatch({ ...flat, ...allOff }, Object.keys(allOff), snap.panel)).toThrow(ZodError);
  });

  it("pinta la paleta en español con las secciones de Matrix", () => {
    const out = html(h(SettingsCommand, { sections: settingsSections, settings: settingDefinitions, defaultValues: toFlat(snap) }));
    expect(out).toContain("Buscar ajustes");
    expect(out).toContain("Empresa y facturación");
    expect(out).toContain("Zona horaria");
    expect(out).not.toMatch(/Search settings|Northwind/);
  });

  it("pinta Seguridad y Sesiones con su contenido propio y sin contarlos como cambios", () => {
    const controls = { "two-factor": h("b", null, "2FA-ACTIVA"), "sessions-list": h("ul", null, h("li", null, "Chrome en macOS")) };
    const out = html(h(SettingsCommand, { sections: settingsSections, settings: settingDefinitions, defaultValues: toFlat(snap), controls }));
    expect(out).toContain("Seguridad");
    expect(out).toContain("Sesiones abiertas");
    expect(out).toContain("2FA-ACTIVA");
    expect(out).toContain("Chrome en macOS");
    expect(out).not.toContain("sin guardar");
  });
});
