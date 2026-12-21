import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ApiKeys } from "@/components/arc/blocks/api-keys/api-keys";
import { Integrations } from "@/components/arc/blocks/integrations/integrations";
import { toApiKeyRow } from "@/lib/dev/api-key-rows";

const now = new Date("2026-12-21T12:00:00Z");
const base = { id: "k1", name: "Home Assistant", prefix: "mx_abcdefg", scope: "read" as const, projectId: null, lastUsedAt: null, expiresAt: null, createdAt: new Date("2026-12-01T12:00:00Z") };

describe("llaves de API", () => {
  it("una llave sin usar no se marca como olvidada", () => {
    const r = toApiKeyRow(base, { name: "Julio" }, [], now);
    expect(r.used).toBe("never");
    expect(r.idle).toBeUndefined();
    expect(r.project).toBeUndefined();
  });

  it("avisa de llaves sin uso en 30 días y de las caducadas", () => {
    const idle = toApiKeyRow({ ...base, lastUsedAt: new Date("2026-11-01T12:00:00Z") }, { name: "Julio" }, [], now);
    expect(idle.idle).toMatch(/50 días/);
    const expired = toApiKeyRow({ ...base, expiresAt: new Date("2026-12-20T12:00:00Z") }, { name: "Julio" }, [], now);
    expect(expired.expires).toBe("Caducada");
    expect(expired.idle).toMatch(/caducó/);
  });

  it("muestra el proyecto al que está limitada", () => {
    const r = toApiKeyRow({ ...base, projectId: "p1", scope: "write" }, { name: "Julio" }, [{ id: "p1", name: "Matrix" }], now);
    expect(r.project).toBe("Matrix");
    expect(r.scope).toBe("write");
  });

  it("el bloque pinta las llaves reales en español", () => {
    const row = toApiKeyRow(base, { name: "Julio" }, [], now);
    const out = html(h(ApiKeys, { keys: [row], projects: [], onCreate: async () => ({ error: "x" }), onRevoke: async () => {} }));
    expect(out).toContain("Llaves de API");
    expect(out).toContain("mx_abcdefg••••");
    expect(out).toContain("Sin usar");
    expect(out).not.toMatch(/Halden|Emma|sk_live|Production server/);
  });
});

describe("integraciones", () => {
  it("pinta el catálogo de Matrix con su estado", () => {
    const out = html(
      h(Integrations, {
        items: [
          { id: "google", name: "Google", category: "correo", description: "Gmail y Calendar", access: [], icon: null, connected: true, detail: "Cuentas: yo@ejemplo.com", connectHref: "/api/connect/google" },
          { id: "spotify", name: "Spotify", category: "casa", description: "Música", access: [], icon: null, connected: false, connectHref: "/api/auth/spotify", canDisconnect: true },
        ],
        categories: [{ id: "correo", label: "Correo y agenda" }, { id: "casa", label: "Casa y ocio" }, { id: "ia", label: "IA" }],
      }),
    );
    expect(out).toContain("Integraciones");
    expect(out).toContain("Conectada");
    expect(out).toContain("Conectar");
    expect(out).toContain("Correo y agenda");
    // Una categoría sin integraciones no aparece como filtro.
    expect(out).not.toContain(">IA<");
    expect(out).not.toMatch(/Slack|Snowflake|Mixpanel/);
  });
});
