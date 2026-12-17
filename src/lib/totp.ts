import { randomBytes } from "node:crypto";
import { createTOTPKeyURI, verifyTOTPWithGracePeriod } from "@oslojs/otp";
import { encodeBase32NoPadding } from "@oslojs/encoding";
import { sha256Hex } from "./crypto";

export const TOTP_PERIOD = 30;
export const TOTP_DIGITS = 6;

export function newTotpKey(): Uint8Array {
  return new Uint8Array(randomBytes(20));
}

export function totpUri(accountName: string, key: Uint8Array): string {
  return createTOTPKeyURI("Matrix", accountName, key, TOTP_PERIOD, TOTP_DIGITS);
}

/** Clave legible para escribirla a mano en la app de autenticación. */
export function totpManualKey(key: Uint8Array): string {
  return encodeBase32NoPadding(key).replace(/(.{4})/g, "$1 ").trim();
}

export function verifyTotp(key: Uint8Array, code: string): boolean {
  const clean = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(clean)) return false;
  // Acepta el código anterior/siguiente por desfase de reloj (30 s).
  return verifyTOTPWithGracePeriod(key, TOTP_PERIOD, TOTP_DIGITS, clean, 30);
}

/** Genera códigos de respaldo legibles: xxxx-xxxx-xx. */
export function newBackupCodes(count = 10): string[] {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from({ length: count }, () => {
    const bytes = randomBytes(10);
    const raw = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
    return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 10)}`;
  });
}

export function hashBackupCode(code: string): string {
  return sha256Hex(code.trim().toLowerCase().replace(/[^a-z0-9]/g, ""));
}

export function keyToBase64(key: Uint8Array): string {
  return Buffer.from(key).toString("base64");
}

export function keyFromBase64(b64: string): Uint8Array {
  return new Uint8Array(Buffer.from(b64, "base64"));
}
