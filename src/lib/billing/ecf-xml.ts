/**
 * Construye el JSON del e-CF según el formato de la DGII (v1.0).
 * Puro: recibe los datos ya cargados, para poder probarlo sin BD ni certificado.
 */
import { computeTotals, round2, type LineInput } from "./money";

export const ECF_LABELS: Record<string, string> = {
  "31": "Crédito Fiscal Electrónica",
  "32": "Consumo Electrónica",
  "33": "Nota de Débito Electrónica",
  "34": "Nota de Crédito Electrónica",
  "41": "Compras Electrónico",
  "43": "Gastos Menores Electrónico",
  "44": "Regímenes Especiales Electrónico",
  "45": "Gubernamental Electrónico",
  "46": "Exportaciones Electrónico",
  "47": "Pagos al Exterior Electrónico",
};

/** Tipos que se pueden emitir desde Matrix (ventas). */
export const SALES_ECF_TYPES = ["31", "32", "33", "34", "44", "45"] as const;

export const MODIFICATION_CODES: Record<string, string> = {
  "1": "Anula el NCF modificado",
  "2": "Corrige texto del comprobante",
  "3": "Corrige montos del NCF modificado",
  "4": "Reemplazo de NCF emitido en contingencia",
  "5": "Referencia factura consumo electrónica",
};

export type EcfEmitter = {
  rnc: string;
  razonSocial: string;
  nombreComercial?: string;
  direccion: string;
  municipio?: string;
  provincia?: string;
  telefono?: string;
  correo?: string;
  website?: string;
  actividadEconomica?: string;
};

export type EcfBuyer = { rnc?: string | null; name: string; email?: string | null; address?: string | null; contact?: string | null };

export type EcfDocInput = {
  type: string;
  encf: string;
  sequenceExpiresAt: string; // YYYY-MM-DD
  issueDate: string; // YYYY-MM-DD
  dueDate?: string | null;
  currency: "DOP" | "USD";
  exchangeRate: number;
  lines: LineInput[];
  retentions: { withholds: boolean; itbisPct: number; isrPct: number };
  emitter: EcfEmitter;
  buyer: EcfBuyer;
  signedAt: string; // dd-MM-yyyy HH:mm:ss
  reference?: { encf: string; issueDate: string; code: string; reason?: string | null };
};

/** YYYY-MM-DD → dd-MM-yyyy */
export const dgiiDate = (d: string) => `${d.slice(8, 10)}-${d.slice(5, 7)}-${d.slice(0, 4)}`;

/** Fecha y hora de firma en hora de Santo Domingo: dd-MM-yyyy HH:mm:ss */
export function dgiiNow(now = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "America/Santo_Domingo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
      .formatToParts(now)
      .map((x) => [x.type, x.value]),
  );
  return `${p.day}-${p.month}-${p.year} ${p.hour === "24" ? "00" : p.hour}:${p.minute}:${p.second}`;
}

export function encfFor(type: string, n: number) {
  return `E${type}${String(n).padStart(10, "0")}`;
}

const clean = <T extends Record<string, unknown>>(o: T): T =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== "")) as T;

export function buildEcf(doc: EcfDocInput) {
  const t = computeTotals(doc.lines, doc.retentions);
  const fx = doc.currency === "USD" ? doc.exchangeRate : 1;
  const dop = (n: number) => round2(n * fx);
  const needsBuyerId = !["32"].includes(doc.type) || t.total * fx >= 250_000;
  const credit = !!doc.dueDate && doc.dueDate !== doc.issueDate;

  const items = doc.lines.map((l, i) => {
    const amount = t.perLine[i].amount;
    const r = t.perLine[i];
    return clean({
      NumeroLinea: i + 1,
      IndicadorFacturacion: l.itbisRate === 18 ? 1 : l.itbisRate === 16 ? 2 : 4,
      Retencion:
        doc.retentions.withholds && (r.itbisWithheld > 0 || r.isrWithheld > 0)
          ? clean({ IndicadorAgenteRetencionoPercepcion: 1, MontoITBISRetenido: dop(r.itbisWithheld) || undefined, MontoISRRetenido: dop(r.isrWithheld) || undefined })
          : undefined,
      NombreItem: l.description.slice(0, 80),
      IndicadorBienoServicio: l.kind === "good" ? 1 : 2,
      DescripcionItem: l.description.length > 80 ? l.description.slice(0, 1000) : undefined,
      CantidadItem: l.quantity,
      PrecioUnitarioItem: dop(l.unitPrice),
      DescuentoMonto: l.discount ? dop(l.discount) : undefined,
      TablaSubDescuento: l.discount ? { SubDescuento: { TipoSubDescuento: "$", MontoSubDescuento: dop(l.discount) } } : undefined,
      OtraMonedaDetalle:
        doc.currency === "USD" ? clean({ PrecioOtraMoneda: l.unitPrice, DescuentoOtraMoneda: l.discount || undefined, MontoItemOtraMoneda: amount }) : undefined,
      MontoItem: dop(amount),
    });
  });

  const totales = clean({
    MontoGravadoTotal: t.gravadoTotal ? dop(t.gravadoTotal) : undefined,
    MontoGravadoI1: t.gravado18 ? dop(t.gravado18) : undefined,
    MontoGravadoI2: t.gravado16 ? dop(t.gravado16) : undefined,
    MontoExento: t.exento ? dop(t.exento) : undefined,
    ITBIS1: t.gravado18 ? 18 : undefined,
    ITBIS2: t.gravado16 ? 16 : undefined,
    TotalITBIS: t.gravadoTotal ? dop(t.itbisTotal) : undefined,
    TotalITBIS1: t.gravado18 ? dop(t.itbis18) : undefined,
    TotalITBIS2: t.gravado16 ? dop(t.itbis16) : undefined,
    MontoTotal: dop(t.total),
    TotalITBISRetenido: t.itbisWithheld ? dop(t.itbisWithheld) : undefined,
    TotalISRRetencion: t.isrWithheld ? dop(t.isrWithheld) : undefined,
  });

  const ecf = {
    ECF: clean({
      Encabezado: clean({
        Version: "1.0",
        IdDoc: clean({
          TipoeCF: doc.type,
          eNCF: doc.encf,
          // La nota de crédito (34) no lleva vencimiento de secuencia.
          FechaVencimientoSecuencia: doc.type === "34" ? undefined : dgiiDate(doc.sequenceExpiresAt),
          IndicadorNotaCredito: doc.type === "34" ? (daysBetween(doc.reference?.issueDate, doc.issueDate) > 30 ? 1 : 0) : undefined,
          // 0 = los precios no incluyen ITBIS.
          IndicadorMontoGravado: 0,
          TipoIngresos: "01",
          TipoPago: credit ? 2 : 1,
          FechaLimitePago: credit && doc.dueDate ? dgiiDate(doc.dueDate) : undefined,
          TotalPaginas: 1,
        }),
        Emisor: clean({
          RNCEmisor: doc.emitter.rnc,
          RazonSocialEmisor: doc.emitter.razonSocial,
          NombreComercial: doc.emitter.nombreComercial,
          DireccionEmisor: doc.emitter.direccion,
          Municipio: doc.emitter.municipio,
          Provincia: doc.emitter.provincia,
          TablaTelefonoEmisor: doc.emitter.telefono ? { TelefonoEmisor: doc.emitter.telefono } : undefined,
          CorreoEmisor: doc.emitter.correo,
          WebSite: doc.emitter.website,
          ActividadEconomica: doc.emitter.actividadEconomica,
          FechaEmision: dgiiDate(doc.issueDate),
        }),
        Comprador:
          needsBuyerId || doc.buyer.rnc
            ? clean({
                RNCComprador: doc.buyer.rnc?.replace(/\D/g, ""),
                RazonSocialComprador: doc.buyer.name,
                ContactoComprador: doc.buyer.contact,
                CorreoComprador: doc.buyer.email,
                DireccionComprador: doc.buyer.address,
              })
            : undefined,
        Totales: totales,
        OtraMoneda:
          doc.currency === "USD"
            ? clean({
                TipoMoneda: "USD",
                TipoCambio: doc.exchangeRate,
                MontoGravadoTotalOtraMoneda: t.gravadoTotal || undefined,
                MontoGravado1OtraMoneda: t.gravado18 || undefined,
                MontoGravado2OtraMoneda: t.gravado16 || undefined,
                MontoExentoOtraMoneda: t.exento || undefined,
                TotalITBISOtraMoneda: t.itbisTotal || undefined,
                TotalITBIS1OtraMoneda: t.itbis18 || undefined,
                TotalITBIS2OtraMoneda: t.itbis16 || undefined,
                MontoTotalOtraMoneda: t.total,
              })
            : undefined,
      }),
      DetallesItems: { Item: items },
      InformacionReferencia: doc.reference
        ? clean({
            NCFModificado: doc.reference.encf,
            FechaNCFModificado: dgiiDate(doc.reference.issueDate),
            CodigoModificacion: doc.reference.code,
            RazonModificacion: doc.reference.reason?.slice(0, 90),
          })
        : undefined,
      FechaHoraFirma: doc.signedAt,
    }),
  };
  return { json: ecf, totals: t };
}

function daysBetween(a?: string, b?: string) {
  if (!a || !b) return 0;
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000);
}
