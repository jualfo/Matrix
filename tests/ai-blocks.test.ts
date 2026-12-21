import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { providerHealth } from "@/lib/ai/health";
import { ChatComposer, composeMessage, composerCommands, composerModels } from "@/components/ai/chat-composer";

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

describe("caja de mensaje de IA 360", () => {
  const providers = [
    { id: "claude" as const, label: "Claude", color: "#d97757", connected: true, models: [{ id: "", label: "Predeterminado" }, { id: "opus", label: "Opus" }] },
    { id: "gemini" as const, label: "Gemini", color: "#4f8ef7", connected: false, models: [{ id: "", label: "Predeterminado" }] },
  ];

  it("modelos: los de proveedores sin conectar se ven pero no se eligen", () => {
    const m = composerModels(providers);
    expect(m.map((x) => x.id)).toEqual(["claude:", "claude:opus", "gemini:"]);
    expect(m.find((x) => x.id === "claude:opus")?.name).toBe("Claude Opus");
    expect(m.find((x) => x.id === "gemini:")?.disabled).toBe(true);
  });

  it("comandos: los de siempre y los prompts guardados, sin repetir nombre", () => {
    const c = composerCommands([{ id: "p1", title: "Resumir", body: "Hazme un resumen" }, { id: "p2", title: "Correo de cobro", body: "Redacta…" }]);
    expect(c.map((x) => x.label)).toEqual(["/resumir", "/tareas", "/tabla", "/resumir-2", "/correo-de-cobro"]);
    expect(c.at(-1)?.body).toBe("Redacta…");
  });

  it("los archivos de texto viajan dentro del mensaje", () => {
    const msg = composeMessage({ text: "Revisa esto", tokens: [], attachments: [{ id: "a", source: "file", kind: "text", name: "notas.md", meta: "", size: 5, status: "ready", progress: 1, text: "hola" }] });
    expect(msg).toBe("Revisa esto\n\nArchivo notas.md\nhola");
  });

  it("pinta la caja en español con el modelo elegido", () => {
    const out = html(h(ChatComposer, { providers, provider: "claude", model: "opus", onModel: () => {}, prompts: [], projects: [{ id: "x", name: "Matrix" }], useContext: true, onUseContext: () => {}, busy: false, onSend: () => {}, onStop: () => {} }));
    expect(out).toContain("Opus");
    expect(out).toContain("Contexto de Matrix");
    expect(out).toContain("Escribe a Claude");
    expect(out).not.toMatch(/Web search|Extended thinking|Google Drive|Q4 launch/);
  });
});

import { monitorHealth } from "@/lib/infra/monitor-health";

describe("estado de los monitores", () => {
  const base = { id: "m1", name: "Web", kind: "http" as const, target: "https://ejemplo.com", status: "up" as const, consecutiveFailures: 0, lastCheckAt: at(0), lastError: null };

  it("un monitor sano: disponibilidad del día y mediana de latencia", () => {
    const [m] = monitorHealth([base], [
      { monitorId: "m1", ok: true, latencyMs: 100, error: null, createdAt: at(3) },
      { monitorId: "m1", ok: true, latencyMs: 300, error: null, createdAt: at(2) },
      { monitorId: "m1", ok: false, latencyMs: null, error: "timeout", createdAt: at(1) },
      { monitorId: "m1", ok: true, latencyMs: 200, error: null, createdAt: at(0.5) },
    ], now);
    expect(m.status).toBe("operational");
    expect(m.latencyMs).toBe(200);
    expect(m.days!.at(-1)!.uptime).toBe(75);
    expect(m.detail).toBe("Web · https://ejemplo.com");
  });

  it("un monitor caído abre una incidencia con su error", () => {
    const [m] = monitorHealth([{ ...base, status: "down", consecutiveFailures: 3, lastError: "HTTP 502" }], [], now);
    expect(m.status).toBe("outage");
    expect(m.incident?.title).toBe("HTTP 502");
  });
});
