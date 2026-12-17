import { describe, expect, it } from "vitest";
import { generateTOTP } from "@oslojs/otp";
import { hashBackupCode, keyFromBase64, keyToBase64, newBackupCodes, newTotpKey, totpUri, verifyTotp } from "@/lib/totp";

describe("2FA TOTP", () => {
  it("acepta el código actual y rechaza otros", () => {
    const key = newTotpKey();
    const code = generateTOTP(key, 30, 6);
    expect(verifyTotp(key, code)).toBe(true);
    expect(verifyTotp(key, code.slice(0, 3) + " " + code.slice(3))).toBe(true);
    expect(verifyTotp(key, "abc123")).toBe(false);
    expect(verifyTotp(newTotpKey(), code)).toBe(false);
  });
  it("serializa la clave", () => {
    const key = newTotpKey();
    expect(keyFromBase64(keyToBase64(key))).toEqual(key);
    expect(totpUri("yo@example.com", key)).toMatch(/^otpauth:\/\/totp\/Matrix:/);
  });
  it("códigos de respaldo", () => {
    const codes = newBackupCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const c of codes) expect(c).toMatch(/^[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{2}$/);
    expect(hashBackupCode(codes[0].toUpperCase())).toBe(hashBackupCode(codes[0]));
    expect(hashBackupCode(codes[0].replace(/-/g, ""))).toBe(hashBackupCode(codes[0]));
  });
});
