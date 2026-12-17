import { describe, expect, it } from "vitest";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/auth/password";

describe("contraseñas", () => {
  it("guarda con scrypt y verifica", async () => {
    const h = await hashPassword("una frase larga y segura");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(h).not.toContain("frase");
    expect(await verifyPassword("una frase larga y segura", h)).toBe(true);
    expect(await verifyPassword("otra frase larga y segura", h)).toBe(false);
  });

  it("usa una sal distinta cada vez", async () => {
    expect(await hashPassword("una frase larga y segura")).not.toBe(await hashPassword("una frase larga y segura"));
  });

  it("rechaza hashes vacíos o raros", async () => {
    expect(await verifyPassword("x", null)).toBe(false);
    expect(await verifyPassword("x", "md5$abc")).toBe(false);
  });

  it("pide contraseñas razonables", () => {
    expect(passwordProblem("corta")).toMatch(/12/);
    expect(passwordProblem("aaaaaaaaaaaaaa")).toMatch(/repetitiva/);
    expect(passwordProblem("julio-matrix-2026!", "julio@x.com")).toMatch(/correo/);
    expect(passwordProblem("caballo bateria grapa", "julio@x.com")).toBeNull();
  });
});
