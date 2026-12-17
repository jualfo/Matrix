import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { decryptWith, encryptWith, generatePassword, newId, newToken, safeEqual, sha256Hex } from "@/lib/crypto";

const key = randomBytes(32).toString("base64");

describe("cifrado del Vault", () => {
  it("cifra y descifra", () => {
    const sealed = encryptWith(key, "contraseña súper secreta 🔐");
    expect(sealed.startsWith("v1.")).toBe(true);
    expect(sealed).not.toContain("secreta");
    expect(decryptWith(key, sealed)).toBe("contraseña súper secreta 🔐");
  });

  it("usa un IV distinto cada vez", () => {
    expect(encryptWith(key, "x")).not.toBe(encryptWith(key, "x"));
  });

  it("rechaza datos manipulados", () => {
    const parts = encryptWith(key, "hola").split(".");
    parts[3] = Buffer.from("adios").toString("base64url");
    expect(() => decryptWith(key, parts.join("."))).toThrow();
  });

  it("rechaza otra clave", () => {
    const sealed = encryptWith(key, "hola");
    expect(() => decryptWith(randomBytes(32).toString("base64"), sealed)).toThrow();
  });

  it("exige clave de 32 bytes", () => {
    expect(() => encryptWith(randomBytes(16).toString("base64"), "x")).toThrow();
  });
});

describe("utilidades criptográficas", () => {
  it("ids de 26 caracteres únicos", () => {
    const ids = new Set(Array.from({ length: 1000 }, newId));
    expect(ids.size).toBe(1000);
    for (const id of ids) expect(id).toMatch(/^[0-9a-z]{26}$/);
  });
  it("tokens y hashes", () => {
    const t = newToken();
    expect(t.length).toBeGreaterThanOrEqual(26);
    expect(sha256Hex(t)).toMatch(/^[0-9a-f]{64}$/);
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
  });
  it("genera contraseñas con la longitud pedida", () => {
    expect(generatePassword(24)).toHaveLength(24);
    expect(generatePassword(16, false)).toMatch(/^[A-Za-z0-9]{16}$/);
  });
});
