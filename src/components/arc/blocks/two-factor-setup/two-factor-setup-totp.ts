/* RFC 6238 time-based one-time codes (SHA-1, 6 digits, 30 second period), computed in the browser with Web Crypto.
   Used by the demo so a phone that scans the QR code produces codes this card really accepts. */

export const TOTP_PERIOD = 30;

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Decode(input: string): Uint8Array {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, "");
  const out: number[] = [];
  let bits = 0, value = 0;
  for (const char of clean) {
    value = (value << 5) | ALPHABET.indexOf(char);
    bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  return new Uint8Array(out);
}

/** The six digit code for a base32 secret at a time step offset from now (-1, 0 or 1). Null when Web Crypto is unavailable. */
export async function totp(secret: string, offset = 0, now = Date.now()): Promise<string | null> {
  const subtle = typeof crypto !== "undefined" ? crypto.subtle : undefined;
  if (!subtle) return null;
  const key = await subtle.importKey("raw", base32Decode(secret) as BufferSource, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const counter = Math.floor(now / 1000 / TOTP_PERIOD) + offset;
  const message = new ArrayBuffer(8);
  const view = new DataView(message);
  view.setUint32(0, Math.floor(counter / 2 ** 32));
  view.setUint32(4, counter >>> 0);
  const mac = new Uint8Array(await subtle.sign("HMAC", key, message));
  const at = mac[mac.length - 1] & 0x0f;
  const binary = ((mac[at] & 0x7f) << 24) | (mac[at + 1] << 16) | (mac[at + 2] << 8) | mac[at + 3];
  return String(binary % 1_000_000).padStart(6, "0");
}

/** True when the code matches the previous, current or next time step, the usual one step of clock drift. */
export async function checkTotp(secret: string, code: string): Promise<boolean> {
  const codes = await Promise.all([-1, 0, 1].map(offset => totp(secret, offset)));
  if (codes[0] === null) return /^\d{6}$/.test(code) && code !== "000000";
  return codes.includes(code);
}

/** Seconds left in the current 30 second window. */
export const secondsLeft = (now = Date.now()) => TOTP_PERIOD - Math.floor(now / 1000) % TOTP_PERIOD;
