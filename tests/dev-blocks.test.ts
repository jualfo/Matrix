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

import { TeamMembers } from "@/components/arc/blocks/team-members/team-members";

describe("equipo", () => {
  const noop = async () => ({});
  const props = {
    members: [
      { id: "1", name: "Julio Jiménez", email: "julio@ejemplo.com", role: "owner" as const, active: "Activo ahora", online: true, you: true },
      { id: "2", name: "Ana Pérez", email: "ana@ejemplo.com", role: "editor" as const, active: "Activo hace 2 h" },
    ],
    invites: [{ id: "i1", email: "luis@ejemplo.com", role: "viewer" as const, sent: "Invitada hace 1 día" }],
    onInvite: noop,
    onChangeRole: noop,
    onRemove: noop,
    onResend: noop,
    onRevoke: noop,
  };

  it("el Owner ve el formulario, los roles y las acciones", () => {
    const out = html(h(TeamMembers, { ...props, canManage: true }));
    expect(out).toContain("Invitar personas");
    expect(out).toContain("Rol de Ana Pérez");
    expect(out).toContain("Reenviar");
    expect(out).toContain("3</span>");
    expect(out).not.toMatch(/Fieldnote|Emma Collins|of \d+ seats/);
  });

  it("los demás solo ven el directorio", () => {
    const out = html(h(TeamMembers, { ...props, canManage: false }));
    expect(out).not.toContain("Invitar personas");
    expect(out).not.toContain("Rol de Ana Pérez");
    expect(out).not.toContain("Reenviar");
    expect(out).toContain("Editor");
  });
});

import { MODULES } from "@/lib/modules";

describe("menú del teléfono sin duplicados", () => {
  it("los módulos con navegación propia (salvo IA) no repiten sus secciones en el menú", async () => {
    const src = (await import("node:fs")).readFileSync("src/components/shell/mobile-nav.tsx", "utf8");
    expect(src).toContain('(m.sections.length > 1 && !m.ownNav)');
    const own = MODULES.filter((m) => m.ownNav).map((m) => m.id).sort();
    expect(own).toEqual(["ajustes", "correo", "ia"]);
  });
});
