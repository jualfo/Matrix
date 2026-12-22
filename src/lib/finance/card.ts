/** Utilidades puras de tarjetas (sin datos sensibles guardados aquí). */

export type CardData = {
  number: string;
  nameOnCard: string | null;
  expiry: string | null;
  cvv: string | null;
  bankPhone: string | null;
  notes: string | null;
};

export function digits(v: string) {
  return v.replace(/\D/g, "");
}

/** Algoritmo de Luhn: detecta números mal escritos. */
export function luhn(num: string) {
  const d = digits(num);
  if (d.length < 12 || d.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

export function networkOf(num: string): string | null {
  const d = digits(num);
  if (/^4/.test(d)) return "visa";
  if (/^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/.test(d)) return "mastercard";
  if (/^3[47]/.test(d)) return "amex";
  if (/^(6011|65|64[4-9])/.test(d)) return "discover";
  if (/^3(0[0-5]|[68])/.test(d)) return "diners";
  if (/^35/.test(d)) return "jcb";
  return null;
}

/** 4111111111111111 → «4111 1111 1111 1111» (Amex 4-6-5). */
export function groupNumber(num: string) {
  const d = digits(num);
  if (/^3[47]/.test(d)) return [d.slice(0, 4), d.slice(4, 10), d.slice(10)].filter(Boolean).join(" ");
  return d.replace(/(.{4})/g, "$1 ").trim();
}

/** MM/AA válido y no vencido respecto a `today` (YYYY-MM). */
export function expiryProblem(v: string, today: string): string | null {
  const m = /^(\d{2})\s*\/\s*(\d{2}|\d{4})$/.exec(v.trim());
  if (!m) return "El vencimiento va como MM/AA";
  const month = Number(m[1]);
  if (month < 1 || month > 12) return "Mes de vencimiento no válido";
  const year = m[2].length === 2 ? 2000 + Number(m[2]) : Number(m[2]);
  const exp = `${year}-${String(month).padStart(2, "0")}`;
  return exp < today ? "Esa tarjeta ya está vencida" : null;
}

/** Cuánto dura visible una tarjeta desbloqueada. */
export const CARD_REVEAL_MS = 15 * 60 * 1000;
