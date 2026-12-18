import "server-only";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import type { Client, Invoice, InvoiceLine } from "@/db/schema";
import { computeTotals, formatMoney } from "./money";
import { ECF_LABELS, dgiiDate } from "./ecf-xml";
import type { BillingSettings } from "./settings";

/** Representación impresa de la factura (o cotización) en PDF. */
export async function invoicePdf(inv: Invoice, lines: InvoiceLine[], client: Client, s: BillingSettings): Promise<Buffer> {
  const doc = new PDFDocument({ size: "LETTER", margin: 48, info: { Title: inv.encf ?? `Factura ${inv.number}`, Author: s.razonSocial || "Matrix" } });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));

  const money = (n: number) => formatMoney(n, inv.currency);
  const t = computeTotals(
    lines.map((l) => ({ description: l.description, kind: l.kind, quantity: l.quantity, unitPrice: l.unitPrice, discount: l.discount, itbisRate: l.itbisRate })),
    { withholds: client.withholds && inv.kind === "invoice", itbisPct: s.retainItbisPct, isrPct: s.retainIsrPct },
  );
  const title =
    inv.kind === "quote" ? "Cotización" : inv.ecfType ? `Factura de ${ECF_LABELS[inv.ecfType]}`.replace("Factura de Nota", "Nota") : "Factura";
  const gray = "#666";
  const W = doc.page.width - 96;

  // Emisor
  doc.fontSize(16).fillColor("#000").font("Helvetica-Bold").text(s.nombreComercial || s.razonSocial || "Tu empresa", 48, 48, { width: W / 2 });
  doc.font("Helvetica").fontSize(9).fillColor(gray);
  if (s.nombreComercial && s.razonSocial) doc.text(s.razonSocial);
  if (s.rnc) doc.text(`RNC ${s.rnc}`);
  [s.direccion, [s.municipio, s.provincia].filter(Boolean).join(", "), s.telefono, s.correo, s.website].filter(Boolean).forEach((x) => doc.text(x));

  // Encabezado del documento
  doc.font("Helvetica-Bold").fontSize(12).fillColor("#000").text(title, 48 + W / 2, 48, { width: W / 2, align: "right" });
  doc.font("Helvetica").fontSize(9).fillColor(gray);
  const right = (label: string, value: string) => doc.text(`${label}: ${value}`, { width: W / 2, align: "right" });
  doc.x = 48 + W / 2;
  if (inv.encf) right("e-NCF", inv.encf);
  right(inv.kind === "quote" ? "Cotización No." : "No. interno", String(inv.number).padStart(5, "0"));
  right("Fecha de emisión", dgiiDate(inv.issueDate));
  if (inv.dueDate) right(inv.kind === "quote" ? "Válida hasta" : "Vence", dgiiDate(inv.dueDate));
  if (inv.sequenceExpiresAt && inv.ecfType !== "34") right("Vencimiento secuencia", dgiiDate(inv.sequenceExpiresAt));
  if (inv.currency === "USD") right("Tasa", `RD$${inv.exchangeRate}`);

  // Cliente
  let y = Math.max(doc.y, 150) + 16;
  doc.roundedRect(48, y, W, 58, 6).fillColor("#f5f5f5").fill();
  doc.fillColor(gray).fontSize(8).text("CLIENTE", 60, y + 8);
  doc.fillColor("#000").font("Helvetica-Bold").fontSize(10).text(client.name, 60, y + 20, { width: W - 24 });
  doc.font("Helvetica").fontSize(9).fillColor(gray).text([client.rnc ? `RNC/Cédula ${client.rnc}` : null, client.address, client.email].filter(Boolean).join(" · "), 60, y + 34, { width: W - 24 });
  y += 74;

  // Líneas
  const cols = [
    { k: "Descripción", w: W - 330, a: "left" as const },
    { k: "Cant.", w: 45, a: "right" as const },
    { k: "Precio", w: 75, a: "right" as const },
    { k: "Desc.", w: 60, a: "right" as const },
    { k: "ITBIS", w: 60, a: "right" as const },
    { k: "Importe", w: 90, a: "right" as const },
  ];
  const row = (vals: string[], bold = false) => {
    let x = 48;
    const h = Math.max(...vals.map((v, i) => doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(9).heightOfString(v, { width: cols[i].w - 6 })));
    if (y + h > doc.page.height - 140) {
      doc.addPage();
      y = 48;
    }
    vals.forEach((v, i) => {
      doc.fillColor(bold ? gray : "#000").text(v, x + 3, y, { width: cols[i].w - 6, align: cols[i].a });
      x += cols[i].w;
    });
    y += h + 6;
    doc.moveTo(48, y - 3).lineTo(48 + W, y - 3).strokeColor("#e5e5e5").lineWidth(0.5).stroke();
  };
  row(cols.map((c) => c.k), true);
  lines.forEach((l, i) =>
    row([
      l.description,
      String(l.quantity),
      money(l.unitPrice),
      l.discount ? money(l.discount) : "—",
      l.itbisRate ? `${l.itbisRate}%` : "Exento",
      money(t.perLine[i].amount),
    ]),
  );

  // Totales
  y += 8;
  const tot = (label: string, value: string, bold = false) => {
    doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(bold ? 11 : 9).fillColor(bold ? "#000" : gray);
    doc.text(label, 48 + W - 260, y, { width: 150, align: "right" });
    doc.text(value, 48 + W - 100, y, { width: 100, align: "right" });
    y += bold ? 18 : 14;
  };
  tot("Subtotal", money(t.subtotal));
  if (t.discountTotal) tot("Descuentos", `-${money(t.discountTotal)}`);
  if (t.gravado18) tot("ITBIS 18%", money(t.itbis18));
  if (t.gravado16) tot("ITBIS 16%", money(t.itbis16));
  if (t.exento) tot("Exento", money(t.exento));
  tot("Total", money(t.total), true);
  if (t.itbisWithheld || t.isrWithheld) {
    if (t.itbisWithheld) tot("ITBIS retenido", `-${money(t.itbisWithheld)}`);
    if (t.isrWithheld) tot("ISR retenido", `-${money(t.isrWithheld)}`);
    tot("Neto a pagar", money(t.netToReceive), true);
  }
  if (inv.amountPaid > 0 && inv.kind === "invoice") {
    tot("Pagado", `-${money(inv.amountPaid)}`);
    tot("Pendiente", money(Math.max(0, t.netToReceive - inv.amountPaid)), true);
  }

  // Notas, términos y datos de pago
  let yText = y + 6;
  doc.fillColor("#000").font("Helvetica").fontSize(9);
  for (const [label, text] of [
    ["Notas", inv.notes],
    ["Términos", inv.terms],
    ["Datos de pago", inv.paymentInfo],
  ] as const) {
    if (!text) continue;
    doc.font("Helvetica-Bold").fillColor(gray).text(label, 48, yText, { width: W - 160 });
    doc.font("Helvetica").fillColor("#000").text(text, { width: W - 160 });
    yText = doc.y + 8;
  }

  // Timbre e-CF: QR, código de seguridad y fecha de firma.
  if (inv.qrUrl && inv.securityCode) {
    const qr = await QRCode.toBuffer(inv.qrUrl, { margin: 0, width: 220 });
    const qy = Math.min(Math.max(yText, y) + 10, doc.page.height - 150);
    doc.image(qr, 48, qy, { width: 90 });
    doc.fontSize(8).fillColor(gray).text(`Código de seguridad: ${inv.securityCode}`, 146, qy + 20);
    if (inv.signedAt) doc.text(`Fecha de firma digital: ${inv.signedAt}`, 146, qy + 32);
    doc.text("Representación impresa de un Comprobante Fiscal Electrónico.", 146, qy + 44);
  }
  doc.end();
  return done;
}
