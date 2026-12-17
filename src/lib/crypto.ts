import { createCipheriv, createDecipheriv, createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

/**
 * Cifrado del Vault: AES-256-GCM con la clave maestra (MATRIX_MASTER_KEY).
 * Formato: "v1.<iv>.<tag>.<ciphertext>" en base64url.
 * La clave se pasa explícitamente para poder probarla sin variables de entorno.
 */
const VERSION = "v1";

function keyFrom(base64Key: string): Buffer {
  const key = Buffer.from(base64Key, "base64");
  if (key.length !== 32) throw new Error("La clave maestra debe tener 32 bytes");
  return key;
}

export function encryptWith(base64Key: string, plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(base64Key), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString("base64url"), tag.toString("base64url"), ct.toString("base64url")].join(".");
}

export function decryptWith(base64Key: string, sealed: string): string {
  const [version, iv, tag, ct] = sealed.split(".");
  if (version !== VERSION || !iv || !tag || ct === undefined) throw new Error("Formato de secreto no válido");
  const decipher = createDecipheriv("aes-256-gcm", keyFrom(base64Key), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ct, "base64url")), decipher.final()]).toString("utf8");
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz"; // Crockford base32 sin i, l, o, u

/** Identificador aleatorio de 26 caracteres (130 bits). */
export function newId(): string {
  const bytes = randomBytes(26);
  let out = "";
  for (const b of bytes) out += ALPHABET[b % 32];
  return out;
}

/** Token aleatorio para cookies de sesión (160 bits). */
export function newToken(): string {
  return randomBytes(20).toString("base64url");
}

/** Contraseña aleatoria con letras, números y símbolos (sin sesgo). */
export function generatePassword(length = 20, symbols = true): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789" + (symbols ? "!@#$%^&*-_=+?" : "");
  let out = "";
  for (let i = 0; i < length; i++) out += chars[randomInt(chars.length)];
  return out;
}
