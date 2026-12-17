import { describe, expect, it } from "vitest";
import { daysUntil, positionBetween, projectKey, slugify } from "@/lib/utils";
import { can } from "@/lib/auth/permissions";
import { moduleForPath } from "@/lib/modules";

describe("utilidades", () => {
  it("slugify", () => {
    expect(slugify("La Ibérica — Tienda Online!")).toBe("la-iberica-tienda-online");
    expect(slugify("  ")).toBe("");
  });
  it("projectKey", () => {
    expect(projectKey("Matrix")).toBe("MAT");
    expect(projectKey("La Ibérica Tienda")).toBe("LIT");
  });
  it("posiciones del Kanban", () => {
    expect(positionBetween(null, null)).toBe(1000);
    expect(positionBetween(1000, null)).toBe(2000);
    expect(positionBetween(null, 1000)).toBe(0);
    expect(positionBetween(1000, 2000)).toBe(1500);
  });
  it("daysUntil", () => {
    const now = new Date("2026-12-17T12:00:00");
    expect(daysUntil("2026-12-20", now)).toBe(4);
    expect(daysUntil(null, now)).toBeNull();
  });
  it("permisos", () => {
    expect(can("owner", "vault.use")).toBe(true);
    expect(can("editor", "vault.use")).toBe(false);
    expect(can("viewer", "tasks.edit")).toBe(false);
  });
  it("módulo activo según la ruta", () => {
    expect(moduleForPath("/").id).toBe("inicio");
    expect(moduleForPath("/proyectos/matrix/tareas").id).toBe("proyectos");
    expect(moduleForPath("/m/infra").id).toBe("infra");
    expect(moduleForPath("/ajustes/seguridad").id).toBe("ajustes");
  });
});
