/** Cálculos de factura. Puro (sin BD) para poder probarlo. */

export type LineInput = {
  description: string;
  kind: "service" | "good";
  quantity: number;
  unitPrice: number;
  discount: number;
  /** 18, 16 o 0 (exento). */
  itbisRate: number;
};

export type Retentions = {
  /** El cliente es agente de retención (empresa o Estado). */
  withholds: boolean;
  /** % del ITBIS que retiene (persona física que presta servicios: 100). */
  itbisPct: number;
  /** % de ISR que retiene sobre servicios (persona física: 10). */
  isrPct: number;
};

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function lineAmount(l: LineInput) {
  return round2(l.quantity * l.unitPrice - l.discount);
}

export function computeTotals(lines: LineInput[], r: Retentions) {
  let subtotal = 0;
  let discountTotal = 0;
  let gravado18 = 0;
  let gravado16 = 0;
  let exento = 0;
  let itbisWithheld = 0;
  let isrWithheld = 0;
  const perLine = lines.map((l) => {
    const amount = lineAmount(l);
    const itbis = round2((amount * l.itbisRate) / 100);
    subtotal += round2(l.quantity * l.unitPrice);
    discountTotal += l.discount;
    if (l.itbisRate === 18) gravado18 += amount;
    else if (l.itbisRate === 16) gravado16 += amount;
    else exento += amount;
    const lineItbisWithheld = r.withholds ? round2((itbis * r.itbisPct) / 100) : 0;
    const lineIsrWithheld = r.withholds && l.kind === "service" ? round2((amount * r.isrPct) / 100) : 0;
    itbisWithheld += lineItbisWithheld;
    isrWithheld += lineIsrWithheld;
    return { amount, itbis, itbisWithheld: lineItbisWithheld, isrWithheld: lineIsrWithheld };
  });
  const itbis18 = round2(gravado18 * 0.18);
  const itbis16 = round2(gravado16 * 0.16);
  const itbisTotal = round2(itbis18 + itbis16);
  const gravadoTotal = round2(gravado18 + gravado16);
  const total = round2(gravadoTotal + round2(exento) + itbisTotal);
  return {
    perLine,
    subtotal: round2(subtotal),
    discountTotal: round2(discountTotal),
    gravado18: round2(gravado18),
    gravado16: round2(gravado16),
    gravadoTotal,
    exento: round2(exento),
    itbis18,
    itbis16,
    itbisTotal,
    itbisWithheld: round2(itbisWithheld),
    isrWithheld: round2(isrWithheld),
    /** Total del documento (lo que figura en el e-CF). */
    total,
    /** Lo que el cliente transfiere después de retener. */
    netToReceive: round2(total - itbisWithheld - isrWithheld),
  };
}

export function formatMoney(n: number, currency: "DOP" | "USD" = "DOP") {
  return new Intl.NumberFormat("es-DO", { style: "currency", currency, minimumFractionDigits: 2 }).format(n);
}

/** Valida RNC (9 dígitos) o cédula (11 dígitos) con su dígito verificador. */
export function validTaxId(id: string): boolean {
  const s = id.replace(/\D/g, "");
  if (s.length === 9) {
    const w = [7, 9, 8, 6, 5, 4, 3, 2];
    const sum = w.reduce((n, x, i) => n + x * Number(s[i]), 0);
    const r = sum % 11;
    const check = r === 0 ? 2 : r === 1 ? 1 : 11 - r;
    return check === Number(s[8]);
  }
  if (s.length === 11) {
    let sum = 0;
    for (let i = 0; i < 10; i++) {
      let p = Number(s[i]) * (i % 2 === 0 ? 1 : 2);
      if (p > 9) p -= 9;
      sum += p;
    }
    return (10 - (sum % 10)) % 10 === Number(s[10]);
  }
  return false;
}
