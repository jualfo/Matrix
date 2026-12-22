import { expect, it } from "vitest";
import { ACTION_CATALOG } from "@/lib/mcp/action-catalog";

it("el catálogo del MCP no tiene ids repetidos", () => {
  const ids = ACTION_CATALOG.map((e) => e.id);
  expect(new Set(ids).size).toBe(ids.length);
});

it("la bóveda, las tarjetas, el 2FA y las contraseñas quedan fuera del MCP", () => {
  const banned = /^(vault|cards|two-factor|password-auth)\./;
  expect(ACTION_CATALOG.filter((e) => banned.test(e.id))).toEqual([]);
  for (const fn of ["changePassword", "createApiKey", "createApiKeyFromBlock", "revealVaultItem", "revealCard", "uploadCertificate"])
    expect(ACTION_CATALOG.some((e) => e.fn === fn)).toBe(false);
});
