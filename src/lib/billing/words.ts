/** Monto en letras, como en los cheques y facturas dominicanas: "Cuarenta mil pesos dominicanos con 00/100". */
const U = ["", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const D = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const C = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];

function under1000(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "cien";
  const c = Math.floor(n / 100);
  const r = n % 100;
  const rest = r < 30 ? U[r] : D[Math.floor(r / 10)] + (r % 10 ? ` y ${U[r % 10]}` : "");
  return [C[c], rest].filter(Boolean).join(" ");
}

export function integerToWords(n: number): string {
  n = Math.floor(Math.abs(n));
  if (n === 0) return "cero";
  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor((n % 1_000_000) / 1000);
  const units = n % 1000;
  const out: string[] = [];
  if (millions) out.push(millions === 1 ? "un millón" : `${integerToWords(millions).replace(/uno$/, "un")} millones`);
  if (thousands) out.push(thousands === 1 ? "mil" : `${under1000(thousands).replace(/veintiuno$/, "veintiún").replace(/uno$/, "un")} mil`);
  if (units) out.push(under1000(units));
  return out.join(" ");
}

export function amountInWords(amount: number, currency: "DOP" | "USD" = "DOP") {
  const cents = Math.round(Math.abs(amount) * 100);
  const int = Math.floor(cents / 100);
  let words = integerToWords(int);
  // "un millón de pesos", "dos millones de pesos"
  if (/millón$|millones$/.test(words)) words += " de";
  words = words.replace(/veintiuno$/, "veintiún").replace(/uno$/, "un");
  const unit = currency === "USD" ? (int === 1 ? "dólar estadounidense" : "dólares estadounidenses") : int === 1 ? "peso dominicano" : "pesos dominicanos";
  const text = `${words} ${unit} con ${String(cents % 100).padStart(2, "0")}/100`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
