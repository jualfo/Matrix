import "server-only";
import { decryptWith, encryptWith } from "./crypto";
import { env } from "./env";

/** Cifra un texto con la clave maestra de Matrix. */
export function seal(plain: string): string {
  return encryptWith(env().MATRIX_MASTER_KEY, plain);
}

/** Descifra un texto sellado con {@link seal}. */
export function open(sealed: string): string {
  return decryptWith(env().MATRIX_MASTER_KEY, sealed);
}
