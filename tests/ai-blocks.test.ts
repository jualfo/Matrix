import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { providerHealth } from "@/lib/ai/health";
import { ModelChoice, pickerCatalog } from "@/components/ai/model-choice";

const now = new Date("2026-12-21T12:00:00Z");
const at = (h: number) => new Date(now.getTime() - h * 3_600_000);
const claude = { id: "claude", name: "Claude", detail: "Claude Pro", connected: true, installed: true };

describe("salud de los proveedores de IA", () => {
  it("un proveedor sin errores funciona y su latencia es la mediana", () => {
    const [p] = providerHealth([claude], [
      { provider: "claude", createdAt: at(3), durationMs: 1000, error: null },
      { provider: "claude", createdAt: at(2), durationMs: 3000, error: null },
      { provider: "claude", createdAt: at(1), durationMs: 2000, error: null },
    ], now);
    expect(p.status).toBe("operational");
    expect(p.latencyMs).toBe(2000);
    expect(p.days).toHaveLength(30);
    expect(p.days!.at(-1)!.uptime).toBe(100);
    expect(p.days![0].uptime).toBeNull();
    expect(p.incident).toBeUndefined();
  });

  it("si la última respuesta falló, aparece como incidencia", () => {
    const [p] = providerHealth([claude], [
      { provider: "claude", createdAt: at(2), durationMs: 1000, error: null },
      { provider: "claude", createdAt: at(1), durationMs: null, error: "Límite del plan alcanzado" },
    ], now);
    expect(p.status).toBe("degraded");
    expect(p.days!.at(-1)!.uptime).toBe(50);
    expect(p.incident?.updates[0].message).toBe("Límite del plan alcanzado");
  });

  it("sin sesión en el servidor está caído", () => {
    const [p] = providerHealth([{ ...claude, connected: false }], [], now);
    expect(p.status).toBe("outage");
    expect(p.incident?.title).toMatch(/iniciar sesión/);
  });
});

describe("selector de modelo", () => {
  const providers = [
    { id: "claude" as const, label: "Claude", color: "#d97757", connected: true, models: [{ id: "", label: "Predeterminado" }, { id: "opus", label: "Opus" }] },
    { id: "gemini" as const, label: "Gemini", color: "#4f8ef7", connected: false, models: [{ id: "", label: "Predeterminado" }] },
  ];

  it("destaca el modelo por defecto de cada plan y marca los que faltan por conectar", () => {
    const c = pickerCatalog(providers);
    expect(c.featured).toEqual(["claude:", "gemini:"]);
    expect(c.models.find((m) => m.id === "claude:opus")?.name).toBe("Claude Opus");
    expect(c.models.find((m) => m.id === "gemini:")?.tag).toBe("Sin conectar");
  });

  it("el botón muestra el modelo elegido", () => {
    const out = html(h(ModelChoice, { providers, provider: "claude", model: "opus", onChange: () => {} }));
    expect(out).toContain("Claude Opus");
    expect(out).toContain("Cambiar modelo");
  });
});
