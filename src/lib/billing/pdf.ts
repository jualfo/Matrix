import "server-only";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { ENVIRONMENT, generateEcfQRCodeURL, generateFcQRCodeURL } from "dgii-ecf";
import type { Client, Invoice, InvoiceLine } from "@/db/schema";
import { computeTotals, formatMoney } from "./money";
import { ECF_LABELS, dgiiDate } from "./ecf-xml";
import type { BillingSettings } from "./settings";
import { FONTS, logoPng, logoSvg, sealPng } from "./pdf-assets";
import { amountInWords } from "./words";

export type PdfFormat = "carta" | "termica";

const DARK = "#163031";
const MINT = "#6bfdd9";
const TEXT = "#1b1f23";
const MUTED = "#5f6b76";
const LINE = "#e3e7eb";
const SOFT = "#f5f7f8";

export { formatTaxId } from "./tax-id";
import { formatTaxId } from "./tax-id";
const phone = (p: string) => {
  const d = p.replace(/\D/g, "");
  return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : p;
};

const ENV: Record<BillingSettings["ecfEnvironment"], ENVIRONMENT> = { TesteCF: ENVIRONMENT.DEV, CerteCF: ENVIRONMENT.CERT, eCF: ENVIRONMENT.PROD };

/** URL del timbre (QR) que lleva a la consulta de la DGII. Si la factura no la guardó, se rehace con sus datos. */
export function timbreUrl(inv: Invoice, client: Client, s: BillingSettings, total: number) {
  if (inv.qrUrl) return inv.qrUrl;
  if (!inv.encf || !inv.securityCode || !s.rnc) return null;
  const totalDop = Math.round(total * (inv.currency === "USD" ? inv.exchangeRate : 1) * 100) / 100;
  if (inv.ecfType === "32" && totalDop < 250_000) return generateFcQRCodeURL(s.rnc, inv.encf, totalDop, inv.securityCode, ENV[s.ecfEnvironment]);
  if (!inv.signedAt) return null;
  return generateEcfQRCodeURL(s.rnc, client.rnc ?? "", inv.encf, totalDop.toFixed(2), dgiiDate(inv.issueDate), inv.signedAt, inv.securityCode, ENV[s.ecfEnvironment]);
}

type Ctx = ReturnType<typeof prepare>;

function prepare(inv: Invoice, lines: InvoiceLine[], client: Client, s: BillingSettings) {
  const t = computeTotals(
    lines.map((l) => ({ description: l.description, kind: l.kind, quantity: l.quantity, unitPrice: l.unitPrice, discount: l.discount, itbisRate: l.itbisRate })),
    { withholds: client.withholds && inv.kind === "invoice", itbisPct: s.retainItbisPct, isrPct: s.retainIsrPct },
  );
  // Una factura ya emitida conserva las retenciones con las que se registró.
  const stored = inv.kind === "invoice" && inv.status !== "draft";
  const itbisWithheld = stored ? inv.itbisWithheld : t.itbisWithheld;
  const isrWithheld = stored ? inv.isrWithheld : t.isrWithheld;
  const net = Math.round((t.total - itbisWithheld - isrWithheld) * 100) / 100;
  const balance = Math.max(0, Math.round((net - inv.amountPaid) * 100) / 100);
  const typeLabel = inv.kind === "quote" ? "Cotización" : inv.ecfType ? `Factura de ${ECF_LABELS[inv.ecfType]}`.replace("Factura de Nota", "Nota") : "Factura";
  const emitter = s.nombreComercial || s.razonSocial || "Tu empresa";
  const signer = s.firmaNombre || s.razonSocial.split(/\s+/).filter((_, i, a) => i === 0 || i === Math.min(2, a.length - 1)).join(" ");
  const status = inv.status === "paid" || (inv.kind === "invoice" && inv.status !== "draft" && inv.status !== "void" && balance === 0 && net > 0) ? "Pagada" : inv.status === "void" ? "Anulada" : inv.status === "draft" ? "Borrador" : inv.kind === "quote" ? "Cotización" : "Pendiente";
  return { inv, lines, client, s, t, itbisWithheld, isrWithheld, net, balance, typeLabel, emitter, signer, status, money: (n: number) => formatMoney(n, inv.currency) };
}

function fonts(doc: PDFKit.PDFDocument) {
  doc.registerFont("r", FONTS.regular);
  doc.registerFont("m", FONTS.semibold);
  doc.registerFont("b", FONTS.bold);
  doc.registerFont("sig", FONTS.signature);
}

function collect(doc: PDFKit.PDFDocument) {
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  return new Promise<Buffer>((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));
}

/** Representación impresa de la factura o cotización: carta (por defecto) o rollo térmico de 80 mm. */
export async function invoicePdf(inv: Invoice, lines: InvoiceLine[], client: Client, s: BillingSettings, format: PdfFormat = "carta"): Promise<Buffer> {
  const c = prepare(inv, lines, client, s);
  const qrUrl = inv.kind === "invoice" ? timbreUrl(inv, client, s, c.t.total) : null;
  const logo = logoSvg(s.logoSvg);
  return format === "termica" ? thermal(c, qrUrl, logo) : letter(c, qrUrl, logo);
}

// ═══════════════════════════ CARTA ═══════════════════════════

async function letter(c: Ctx, qrUrl: string | null, logo: string | null) {
  const { inv, client, s, t, money } = c;
  const M = 40;
  const doc = new PDFDocument({ size: "LETTER", margin: M, bufferPages: true, info: { Title: inv.encf ?? `${c.typeLabel} ${inv.number}`, Author: c.emitter, Subject: c.typeLabel, Creator: "Matrix" } });
  fonts(doc);
  const out = collect(doc);
  const PW = doc.page.width;
  const PH = doc.page.height;
  const W = PW - M * 2;

  const band = () => {
    doc.rect(0, 0, PW, 6).fill(DARK);
    doc.rect(M, 0, 96, 6).fill(MINT);
  };
  band();

  // ── Emisor
  let x = M;
  if (logo) {
    doc.image(await logoPng(logo, DARK), M, 30, { width: 46, height: 46 });
    x = M + 58;
  }
  doc.font("b").fontSize(14).fillColor(TEXT).text(c.emitter, x, 31, { width: 300 - (x - M), lineGap: 1 });
  doc.font("r").fontSize(8.2).fillColor(MUTED);
  const emitterLines = [
    s.nombreComercial && s.razonSocial && s.nombreComercial !== s.razonSocial ? s.razonSocial : null,
    s.actividadEconomica,
    s.rnc ? `RNC ${formatTaxId(s.rnc)}` : null,
    [s.direccion, s.municipio, s.provincia].filter(Boolean).join(", "),
    [s.telefono ? `Tel. ${phone(s.telefono)}` : null, s.correo].filter(Boolean).join("  ·  "),
    s.website,
  ].filter(Boolean) as string[];
  for (const l of emitterLines) doc.text(l, x, doc.y + 1.5, { width: 300 - (x - M) });
  const emitterBottom = doc.y;

  // ── Recuadro del documento
  const bx = PW - M - 226;
  const bw = 226;
  const rows: [string, string][] = [];
  rows.push(["Fecha de emisión", dgiiDate(inv.issueDate)]);
  if (inv.sequenceExpiresAt && inv.ecfType && inv.ecfType !== "34" && inv.ecfType !== "32") rows.push(["Vence secuencia", dgiiDate(inv.sequenceExpiresAt)]);
  rows.push([inv.kind === "quote" ? "Cotización No." : "No. interno", String(inv.number).padStart(5, "0")]);
  if (inv.dueDate) rows.push([inv.kind === "quote" ? "Válida hasta" : "Fecha de pago", dgiiDate(inv.dueDate)]);
  if (inv.currency === "USD") rows.push([inv.exchangeRateDate ? `Tasa BCRD ${dgiiDate(inv.exchangeRateDate)}` : "Tasa", `RD$ ${inv.exchangeRate.toFixed(4)}`]);
  const bh = 74 + Math.ceil(rows.length / 2) * 26;
  doc.roundedRect(bx, 28, bw, bh, 9).fill(DARK);
  doc.font("m").fontSize(7).fillColor(MINT).text(c.typeLabel.toUpperCase(), bx + 14, 40, { width: bw - 28, characterSpacing: 0.6 });
  let by = doc.y + 6;
  if (inv.encf) {
    doc.font("r").fontSize(7).fillColor("#9fb3b4").text("e-NCF", bx + 14, by);
    doc.font("b").fontSize(17).fillColor("#ffffff").text(inv.encf, bx + 14, by + 9, { characterSpacing: 0.4 });
    by += 34;
  } else {
    doc.font("b").fontSize(17).fillColor("#ffffff").text(`No. ${String(inv.number).padStart(5, "0")}`, bx + 14, by);
    by += 26;
  }
  rows.forEach(([k, v], i) => {
    const cx = bx + 14 + (i % 2) * ((bw - 28) / 2);
    const cy = by + Math.floor(i / 2) * 26;
    doc.font("r").fontSize(6.8).fillColor("#9fb3b4").text(k.toUpperCase(), cx, cy, { width: (bw - 28) / 2 - 6, characterSpacing: 0.3 });
    doc.font("m").fontSize(9).fillColor("#ffffff").text(v, cx, cy + 9, { width: (bw - 28) / 2 - 6 });
  });

  // ── Cliente y condiciones
  let y = Math.max(emitterBottom, 28 + bh) + 18;
  const cw = W - 196;
  const cardTop = y;
  doc.font("m").fontSize(7).fillColor(MUTED).text("FACTURAR A", M + 14, y + 12, { characterSpacing: 0.6 });
  doc.font("b").fontSize(10.5).fillColor(TEXT).text(client.name, M + 14, y + 25, { width: cw - 28, lineGap: 1 });
  doc.font("r").fontSize(8.2).fillColor(MUTED);
  const clientLines = [client.rnc ? `${client.rnc.length === 11 ? "Cédula" : "RNC"} ${formatTaxId(client.rnc)}` : null, client.address, client.contactName ? `Atención: ${client.contactName}` : null, [client.email, client.phone ? phone(client.phone) : null].filter(Boolean).join("  ·  ")].filter(Boolean) as string[];
  for (const l of clientLines) doc.text(l, M + 14, doc.y + 2, { width: cw - 28 });
  const leftH = doc.y - cardTop + 12;

  const kx = M + cw + 12;
  const kw = W - cw - 12;
  const conds: [string, string][] = [
    ["Moneda", inv.currency === "USD" ? "Dólares (USD)" : "Pesos dominicanos (DOP)"],
    ["Condición", inv.kind === "quote" ? "Cotización" : inv.dueDate ? "Crédito" : "Contado"],
  ];
  if (inv.kind === "invoice" && inv.ecfType && inv.ecfType !== "34" && inv.ecfType !== "33") conds.push(["Tipo de ingreso", "01 · Operaciones"]);
  let ky = cardTop + 12;
  for (const [k, v] of conds) {
    doc.font("m").fontSize(7).fillColor(MUTED).text(k.toUpperCase(), kx + 12, ky, { characterSpacing: 0.4 });
    doc.font("r").fontSize(8.6).fillColor(TEXT).text(v, kx + 12, ky + 9, { width: kw - 24 });
    ky = doc.y + 6;
  }
  // Estado
  const pill = c.status;
  const pillColor = pill === "Pagada" ? "#127a52" : pill === "Anulada" ? "#b42318" : pill === "Borrador" ? MUTED : "#a15c07";
  doc.font("m").fontSize(7.5);
  const pw = doc.widthOfString(pill.toUpperCase(), { characterSpacing: 0.5 }) + 16;
  doc.roundedRect(kx + 12, ky, pw, 15, 7.5).fillOpacity(0.1).fill(pillColor).fillOpacity(1);
  doc.fillColor(pillColor).text(pill.toUpperCase(), kx + 20, ky + 4, { characterSpacing: 0.5 });
  const rightH = ky + 15 - cardTop + 12;
  const cardH = Math.max(leftH, rightH);
  doc.roundedRect(M, cardTop, cw, cardH, 8).lineWidth(0.8).strokeColor(LINE).stroke();
  doc.roundedRect(kx, cardTop, kw, cardH, 8).lineWidth(0.8).strokeColor(LINE).stroke();
  y = cardTop + cardH + 18;

  // ── Detalle
  const cols = [
    { k: "#", w: 22, a: "left" as const },
    { k: "Descripción", w: W - 22 - 40 - 42 - 80 - 54 - 62 - 84, a: "left" as const },
    { k: "Cant.", w: 40, a: "right" as const },
    { k: "Und.", w: 42, a: "center" as const },
    { k: "Precio", w: 80, a: "right" as const },
    { k: "ITBIS", w: 54, a: "right" as const },
    { k: "Desc.", w: 62, a: "right" as const },
    { k: "Valor", w: 84, a: "right" as const },
  ];
  const header = () => {
    doc.roundedRect(M, y, W, 22, 5).fill(DARK);
    let hx = M;
    doc.font("m").fontSize(7).fillColor("#ffffff");
    cols.forEach((col) => {
      doc.text(col.k.toUpperCase(), hx + 7, y + 8, { width: col.w - 14, align: col.a, characterSpacing: 0.4 });
      hx += col.w;
    });
    y += 26;
  };
  const newPage = () => {
    doc.addPage();
    band();
    y = 40;
  };
  header();
  c.lines.forEach((l, i) => {
    const vals = [
      String(i + 1),
      l.description,
      Number.isInteger(l.quantity) ? String(l.quantity) : l.quantity.toFixed(2),
      l.kind === "service" ? "SERV" : "UND",
      money(l.unitPrice),
      l.itbisRate ? money(t.perLine[i].amount * (l.itbisRate / 100)) : "Exento",
      l.discount ? `-${money(l.discount)}` : "—",
      money(t.perLine[i].amount),
    ];
    doc.font("r").fontSize(8.6);
    const h = Math.max(...vals.map((v, j) => doc.heightOfString(v, { width: cols[j].w - 14 }))) + 12;
    if (y + h > PH - 70) {
      newPage();
      header();
    }
    if (i % 2 === 1) doc.rect(M, y - 2, W, h).fill(SOFT);
    let vx = M;
    vals.forEach((v, j) => {
      doc.font(j === 1 ? "m" : j === 7 ? "m" : "r").fontSize(8.6).fillColor(j === 0 || j === 3 ? MUTED : TEXT).text(v, vx + 7, y + 4, { width: cols[j].w - 14, align: cols[j].a });
      vx += cols[j].w;
    });
    y += h;
  });
  doc.moveTo(M, y + 2).lineTo(M + W, y + 2).lineWidth(0.8).strokeColor(LINE).stroke();
  y += 16;

  // ── Totales (derecha) y monto en letras, notas y pago (izquierda)
  const tw = 236;
  const tx = M + W - tw;
  const totals: [string, string, "n" | "strong" | "minus"][] = [];
  if (t.gravadoTotal) totals.push(["Subtotal gravado", money(t.gravadoTotal), "n"]);
  totals.push(["Subtotal exento", t.exento ? money(t.exento) : "—", "n"]);
  if (t.discountTotal) totals.push(["Descuentos", `-${money(t.discountTotal)}`, "minus"]);
  if (t.gravado18) totals.push(["ITBIS 18%", money(t.itbis18), "n"]);
  if (t.gravado16) totals.push(["ITBIS 16%", money(t.itbis16), "n"]);
  totals.push(["Total ITBIS", t.itbisTotal ? money(t.itbisTotal) : "—", "n"]);
  const needed = totals.length * 16 + 40 + (c.itbisWithheld || c.isrWithheld ? 80 : 0) + (inv.amountPaid ? 34 : 0);
  if (y + needed > PH - 60) newPage();
  let ty = y;
  for (const [k, v] of totals) {
    doc.font("r").fontSize(8.6).fillColor(MUTED).text(k, tx + 12, ty, { width: 120 });
    doc.font("m").fillColor(TEXT).text(v, tx + 120, ty, { width: tw - 132, align: "right" });
    ty += 16;
  }
  ty += 2;
  doc.roundedRect(tx, ty, tw, 32, 7).fill(DARK);
  doc.font("m").fontSize(8).fillColor(MINT).text(inv.kind === "quote" ? "TOTAL COTIZADO" : "TOTAL", tx + 12, ty + 12, { characterSpacing: 0.6 });
  doc.font("b").fontSize(14).fillColor("#ffffff").text(money(t.total), tx + 90, ty + 8, { width: tw - 102, align: "right" });
  ty += 42;
  if (inv.currency === "USD") {
    // Equivalente en pesos con la tasa de la factura (la del Banco Central del día, salvo que se escribiera a mano).
    const dop = new Intl.NumberFormat("es-DO", { style: "currency", currency: "DOP" }).format(Math.round(t.total * inv.exchangeRate * 100) / 100);
    const src = inv.exchangeRateDate ? `tasa del Banco Central del ${dgiiDate(inv.exchangeRateDate)}` : "tasa acordada";
    doc.font("r").fontSize(7.6).fillColor(MUTED).text(`Equivale a ${dop} (${src}: RD$ ${inv.exchangeRate.toFixed(4)})`, tx + 12, ty - 4, { width: tw - 24, align: "right" });
    ty += 10;
  }
  if (c.itbisWithheld || c.isrWithheld) {
    doc.font("m").fontSize(7).fillColor(MUTED).text("RETENCIONES DEL CLIENTE (AL PAGAR)", tx + 12, ty, { characterSpacing: 0.4 });
    ty += 13;
    if (c.itbisWithheld) {
      doc.font("r").fontSize(8.6).fillColor(MUTED).text("ITBIS retenido", tx + 12, ty);
      doc.font("m").fillColor(TEXT).text(`-${money(c.itbisWithheld)}`, tx + 120, ty, { width: tw - 132, align: "right" });
      ty += 15;
    }
    if (c.isrWithheld) {
      const pct = c.net ? Math.round((c.isrWithheld / (t.total - t.itbisTotal || 1)) * 100) : 0;
      doc.font("r").fontSize(8.6).fillColor(MUTED).text(`ISR retenido${pct ? ` (${pct}%)` : ""}`, tx + 12, ty);
      doc.font("m").fillColor(TEXT).text(`-${money(c.isrWithheld)}`, tx + 120, ty, { width: tw - 132, align: "right" });
      ty += 15;
    }
    doc.moveTo(tx + 12, ty + 1).lineTo(tx + tw - 12, ty + 1).lineWidth(0.6).strokeColor(LINE).stroke();
    ty += 7;
    doc.font("b").fontSize(9.5).fillColor(TEXT).text("Neto a recibir", tx + 12, ty);
    doc.text(money(c.net), tx + 120, ty, { width: tw - 132, align: "right" });
    ty += 18;
  }
  if (inv.kind === "invoice" && inv.amountPaid > 0) {
    doc.font("r").fontSize(8.6).fillColor(MUTED).text("Pagado", tx + 12, ty);
    doc.font("m").fillColor("#127a52").text(`-${money(inv.amountPaid)}`, tx + 120, ty, { width: tw - 132, align: "right" });
    ty += 15;
    doc.font("b").fontSize(9.5).fillColor(TEXT).text("Balance pendiente", tx + 12, ty);
    doc.text(money(c.balance), tx + 120, ty, { width: tw - 132, align: "right" });
    ty += 18;
  }

  const lw = W - tw - 24;
  let ly = y;
  const block = (label: string, text: string, font = "r") => {
    doc.font("m").fontSize(7).fillColor(MUTED).text(label.toUpperCase(), M, ly, { width: lw, characterSpacing: 0.5 });
    doc.font(font).fontSize(8.6).fillColor(TEXT).text(text, M, doc.y + 3, { width: lw, lineGap: 1.5 });
    ly = doc.y + 12;
  };
  block("Monto en letras", amountInWords(t.total, inv.currency), "m");
  if (inv.notes) block("Notas", inv.notes);
  if (inv.terms) block("Términos y condiciones", inv.terms);
  if (inv.paymentInfo || s.paymentInfo) block("Datos para el pago", inv.paymentInfo || s.paymentInfo);
  y = Math.max(ly, ty) + 6;

  // ── Pie: timbre DGII, recibido conforme y firma con sello
  const footH = 150;
  const footY = PH - 52 - footH;
  if (y > footY) newPage();
  const fy = Math.max(y, footY);
  doc.moveTo(M, fy).lineTo(M + W, fy).lineWidth(0.8).strokeColor(LINE).stroke();

  if (qrUrl) {
    const qr = await QRCode.toBuffer(qrUrl, { margin: 0, width: 360, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } });
    doc.roundedRect(M, fy + 16, 96, 96, 6).lineWidth(0.8).strokeColor(LINE).stroke();
    doc.image(qr, M + 6, fy + 22, { width: 84, height: 84 });
    const qx = M + 106;
    doc.font("m").fontSize(7).fillColor(MUTED).text("TIMBRE ELECTRÓNICO DGII", qx, fy + 18, { characterSpacing: 0.5 });
    doc.font("r").fontSize(7.5).fillColor(MUTED).text("Código de seguridad", qx, fy + 34);
    doc.font("b").fontSize(11).fillColor(TEXT).text(inv.securityCode ?? "—", qx, fy + 43, { characterSpacing: 1.2 });
    if (inv.signedAt) {
      doc.font("r").fontSize(7.5).fillColor(MUTED).text("Fecha de firma digital", qx, fy + 62);
      doc.font("m").fontSize(8.5).fillColor(TEXT).text(inv.signedAt, qx, fy + 71);
    }
    doc.font("r").fontSize(6.8).fillColor(MUTED).text("Escanee el código para verificar el comprobante en la DGII.", qx, fy + 88, { width: 120, lineGap: 1 });
  }

  // Recibido conforme
  const rx = M + 236;
  const rw = 112;
  doc.moveTo(rx, fy + 98).lineTo(rx + rw, fy + 98).lineWidth(0.7).strokeColor("#9aa4ad").stroke();
  doc.font("m").fontSize(7.5).fillColor(TEXT).text("Recibido conforme", rx, fy + 104, { width: rw, align: "center" });
  doc.font("r").fontSize(6.8).fillColor(MUTED).text("Nombre, firma y fecha", rx, fy + 115, { width: rw, align: "center" });

  // Firma del emisor
  const sx = M + W - 170;
  const sw = 170;
  doc.save();
  doc.rotate(-4, { origin: [sx + sw / 2, fy + 78] });
  doc.font("sig").fontSize(38).fillColor("#16245e").fillOpacity(0.92).text(c.signer, sx - 6, fy + 52, { width: sw + 12, align: "center", lineBreak: false });
  doc.restore();
  doc.fillOpacity(1);
  doc.moveTo(sx, fy + 98).lineTo(sx + sw, fy + 98).lineWidth(0.7).strokeColor("#9aa4ad").stroke();
  doc.font("m").fontSize(7.5).fillColor(TEXT).text(s.razonSocial || c.emitter, sx, fy + 104, { width: sw, align: "center" });
  doc.font("r").fontSize(6.8).fillColor(MUTED).text(`Firma autorizada${s.rnc ? ` · RNC ${formatTaxId(s.rnc)}` : ""}`, sx, fy + 115, { width: sw, align: "center" });

  if (s.sello) {
    const seal = await sealPng({
      name: s.razonSocial || c.emitter,
      bottom: s.rnc ? `RNC ${formatTaxId(s.rnc)}` : s.provincia || "",
      center: s.selloCentro || [s.municipio, "R.D."].filter(Boolean).join(" · "),
      logo,
      seed: inv.encf ?? inv.id,
    });
    doc.image(seal, sx + 14, fy + 8, { width: 116, height: 116 });
  }

  // Numeración y leyenda en todas las páginas
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    doc.page.margins.bottom = 0;
    const py = PH - 34;
    doc.moveTo(M, py - 8).lineTo(M + W, py - 8).lineWidth(0.5).strokeColor(LINE).stroke();
    doc.font("r").fontSize(6.8).fillColor(MUTED);
    const legend = inv.encf ? "Representación impresa de un Comprobante Fiscal Electrónico (e-CF)." : inv.kind === "quote" ? "Cotización sin valor fiscal." : "Documento sin valor fiscal.";
    doc.text(`${legend}${s.website ? `  ·  ${s.website}` : ""}`, M, py, { width: W - 80, lineBreak: false });
    doc.text(`Página ${i + 1} de ${range.count}`, M + W - 80, py, { width: 80, align: "right", lineBreak: false });
  }
  doc.end();
  return out;
}

// ═══════════════════════════ TÉRMICA 80 mm ═══════════════════════════

async function thermal(c: Ctx, qrUrl: string | null, logo: string | null) {
  const [logoImg, qrImg] = await Promise.all([logo ? logoPng(logo, "#000000", 256) : null, qrUrl ? QRCode.toBuffer(qrUrl, { margin: 0, width: 360, errorCorrectionLevel: "M" }) : null]);
  // Primera pasada para medir el largo del ticket; la segunda lo dibuja a su medida.
  const measure = new PDFDocument({ size: [226.77, 4000], margin: 0 });
  fonts(measure);
  measure.on("data", () => {});
  const height = drawThermal(measure, c, logoImg, qrImg) + 18;
  measure.end();

  const doc = new PDFDocument({ size: [226.77, Math.max(300, height)], margin: 0, info: { Title: c.inv.encf ?? `${c.typeLabel} ${c.inv.number}`, Author: c.emitter, Creator: "Matrix" } });
  fonts(doc);
  const out = collect(doc);
  drawThermal(doc, c, logoImg, qrImg);
  doc.end();
  return out;
}

function drawThermal(doc: PDFKit.PDFDocument, c: Ctx, logoImg: Buffer | null, qrImg: Buffer | null) {
  const { inv, client, s, t, money } = c;
  const X = 12;
  const W = 226.77 - X * 2;
  let y = 14;
  const center = (text: string, font: string, size: number, gap = 2) => {
    doc.font(font).fontSize(size).fillColor("#000").text(text, X, y, { width: W, align: "center" });
    y = doc.y + gap;
  };
  const dash = () => {
    y += 3;
    doc.moveTo(X, y).lineTo(X + W, y).lineWidth(0.6).dash(2, { space: 2 }).strokeColor("#000").stroke().undash();
    y += 6;
  };
  const kv = (k: string, v: string, bold = false, size = 7.6) => {
    doc.font(bold ? "b" : "r").fontSize(size).fillColor("#000");
    const h = doc.heightOfString(v, { width: W * 0.55 });
    doc.text(k, X, y, { width: W * 0.45 });
    doc.text(v, X + W * 0.45, y, { width: W * 0.55, align: "right" });
    y += Math.max(h, size * 1.2) + 2;
  };

  if (logoImg) {
    doc.image(logoImg, X + W / 2 - 17, y, { width: 34, height: 34 });
    y += 40;
  }
  center(c.emitter, "b", 10, 1);
  if (s.rnc) center(`RNC ${formatTaxId(s.rnc)}`, "r", 7.4, 0);
  const addr = [s.direccion, s.municipio, s.provincia].filter(Boolean).join(", ");
  if (addr) center(addr, "r", 7.2, 0);
  const contact = [s.telefono ? `Tel. ${phone(s.telefono)}` : null, s.correo].filter(Boolean).join(" · ");
  if (contact) center(contact, "r", 7.2, 0);
  dash();
  center(c.typeLabel.toUpperCase(), "b", 7.8, 1);
  if (inv.encf) center(`e-NCF: ${inv.encf}`, "b", 9.5, 4);
  kv("Fecha de emisión", dgiiDate(inv.issueDate));
  if (inv.sequenceExpiresAt && inv.ecfType && inv.ecfType !== "34" && inv.ecfType !== "32") kv("Vence secuencia", dgiiDate(inv.sequenceExpiresAt));
  kv(inv.kind === "quote" ? "Cotización No." : "No. interno", String(inv.number).padStart(5, "0"));
  if (inv.dueDate) kv(inv.kind === "quote" ? "Válida hasta" : "Fecha de pago", dgiiDate(inv.dueDate));
  dash();
  doc.font("b").fontSize(7.6).fillColor("#000").text("Cliente", X, y);
  y = doc.y + 1;
  doc.font("r").fontSize(7.6).text(client.name, X, y, { width: W });
  y = doc.y + 1;
  if (client.rnc) {
    doc.text(`${client.rnc.length === 11 ? "Cédula" : "RNC"}: ${formatTaxId(client.rnc)}`, X, y, { width: W });
    y = doc.y;
  }
  dash();
  doc.font("b").fontSize(7.2).text("CANT. × PRECIO", X, y, { width: W * 0.6 });
  doc.text("VALOR", X + W * 0.6, y, { width: W * 0.4, align: "right" });
  y = doc.y + 3;
  c.lines.forEach((l, i) => {
    doc.font("m").fontSize(7.6).text(l.description, X, y, { width: W });
    y = doc.y + 1;
    const qty = Number.isInteger(l.quantity) ? String(l.quantity) : l.quantity.toFixed(2);
    doc.font("r").fontSize(7.4).text(`${qty} × ${money(l.unitPrice)}  ·  ${l.itbisRate ? `ITBIS ${l.itbisRate}%` : "Exento"}`, X, y, { width: W * 0.62 });
    doc.text(money(t.perLine[i].amount), X + W * 0.62, y, { width: W * 0.38, align: "right" });
    y = doc.y + 4;
  });
  dash();
  if (t.gravadoTotal) kv("Subtotal gravado", money(t.gravadoTotal));
  kv("Subtotal exento", t.exento ? money(t.exento) : "—");
  if (t.discountTotal) kv("Descuentos", `-${money(t.discountTotal)}`);
  kv("Total ITBIS", t.itbisTotal ? money(t.itbisTotal) : "—");
  y += 2;
  kv("TOTAL", money(t.total), true, 10);
  if (inv.currency === "USD") {
    kv(inv.exchangeRateDate ? `Tasa BCRD ${dgiiDate(inv.exchangeRateDate)}` : "Tasa", `RD$ ${inv.exchangeRate.toFixed(4)}`);
    kv("Equivale a", new Intl.NumberFormat("es-DO", { style: "currency", currency: "DOP" }).format(Math.round(t.total * inv.exchangeRate * 100) / 100));
  }
  if (c.itbisWithheld || c.isrWithheld) {
    if (c.itbisWithheld) kv("ITBIS retenido", `-${money(c.itbisWithheld)}`);
    if (c.isrWithheld) kv("ISR retenido", `-${money(c.isrWithheld)}`);
    kv("Neto a recibir", money(c.net), true, 8);
  }
  if (inv.kind === "invoice" && inv.amountPaid > 0) {
    kv("Pagado", `-${money(inv.amountPaid)}`);
    kv("Balance", money(c.balance), true, 8);
  }
  y += 2;
  doc.font("r").fontSize(6.8).fillColor("#000").text(amountInWords(t.total, inv.currency), X, y, { width: W, align: "center" });
  y = doc.y + 2;
  if (qrImg) {
    dash();
    doc.image(qrImg, X + W / 2 - 52, y, { width: 104, height: 104 });
    y += 110;
    if (inv.securityCode) center(`Código de seguridad: ${inv.securityCode}`, "b", 7.6, 0);
    if (inv.signedAt) center(`Fecha de firma digital: ${inv.signedAt}`, "r", 7.2, 0);
  }
  dash();
  y += 16;
  doc.save();
  doc.font("sig").fontSize(24).fillColor("#000").text(c.signer, X, y - 14, { width: W, align: "center", lineBreak: false });
  doc.restore();
  y += 14;
  doc.moveTo(X + 30, y).lineTo(X + W - 30, y).lineWidth(0.6).strokeColor("#000").stroke();
  y += 3;
  center("Firma autorizada", "r", 7, 6);
  if (inv.terms) center(inv.terms, "r", 6.8, 2);
  center(inv.encf ? "Representación impresa de un Comprobante Fiscal Electrónico." : inv.kind === "quote" ? "Cotización sin valor fiscal." : "Documento sin valor fiscal.", "r", 6.4, 0);
  return y;
}
