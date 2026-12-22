import "server-only";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { FONTS, logoPng, logoSvg } from "@/lib/billing/pdf-assets";
import type { BillingSettings } from "@/lib/billing/settings";
import { formatTaxId } from "@/lib/billing/tax-id";
import { blocksOf, boldRuns } from "./template";

const DARK = "#163031";
const TEXT = "#1b1f23";
const MUTED = "#5f6b76";
const LINE = "#e3e7eb";
const SOFT = "#f5f7f8";
const M = 64;

export const legalNumber = (n: number) => `LEG-${String(n).padStart(4, "0")}`;

/** Evidencia de la aceptación del cliente que va en la última hoja. */
export type Evidence = {
  signerName: string;
  email: string;
  acceptedAt: Date;
  ip: string | null;
  userAgent: string | null;
  acceptedText: string;
  originalHash: string;
  events: { at: Date; text: string }[];
  providerSigns: boolean;
  providerName: string;
  /** Página pública para verificar el contrato (va en un QR en la constancia). */
  verifyUrl?: string;
};

type Input = {
  number: number;
  title: string;
  body: string;
  settings: BillingSettings;
  draft?: boolean;
  evidence?: Evidence;
};

const fmt = (d: Date) =>
  new Intl.DateTimeFormat("es-DO", { timeZone: "America/Santo_Domingo", dateStyle: "long", timeStyle: "medium" }).format(d) + " (hora de Santo Domingo)";

/** El contrato en PDF (carta), con su número y páginas; si hay evidencia, añade la hoja de aceptación. */
export async function contractPdf({ number, title, body, settings: s, draft, evidence }: Input): Promise<Buffer> {
  const doc = new PDFDocument({ size: "LETTER", margins: { top: 96, bottom: 72, left: M, right: M }, bufferPages: true, info: { Title: `${legalNumber(number)} · ${title}`, Author: s.razonSocial || "Matrix", Creator: "Matrix" } });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((r) => doc.on("end", () => r(Buffer.concat(chunks))));
  doc.registerFont("r", FONTS.regular);
  doc.registerFont("m", FONTS.semibold);
  doc.registerFont("b", FONTS.bold);
  const width = doc.page.width - M * 2;
  const logo = logoSvg(s.logoSvg);
  const logoImg = logo ? await logoPng(logo, DARK, 160).catch(() => null) : null;
  const emitter = s.nombreComercial || s.razonSocial || "Matrix";

  const runs = (text: string, size: number, opts: PDFKit.Mixins.TextOptions = {}) => {
    const parts = boldRuns(text);
    parts.forEach((p, i) => doc.font(p.bold ? "m" : "r").fontSize(size).fillColor(TEXT).text(p.text, { ...opts, continued: i < parts.length - 1 }));
  };

  for (const b of blocksOf(body)) {
    if (b.kind === "title") {
      doc.font("b").fontSize(17).fillColor(DARK).text(b.text, { align: "center" });
      doc.moveDown(0.9);
    } else if (b.kind === "heading") {
      if (doc.y > doc.page.height - 150) doc.addPage();
      doc.moveDown(0.4);
      doc.font("b").fontSize(10.5).fillColor(DARK).text(b.text.toUpperCase(), { characterSpacing: 0.3 });
      doc.moveDown(0.35);
    } else if (b.kind === "para") {
      runs(b.text, 10, { align: "justify", lineGap: 2.5 });
      doc.moveDown(0.6);
    } else {
      const bullet = b.kind === "number" ? `${b.n}.` : "•";
      const y = doc.y;
      doc.font("r").fontSize(10).fillColor(MUTED).text(bullet, M + 8, y, { width: 16 });
      doc.y = y;
      doc.x = M + 26;
      runs(b.text, 10, { width: width - 26, lineGap: 2.5 });
      doc.x = M;
      doc.moveDown(0.25);
    }
  }

  // Firmas: quién acepta y cómo.
  doc.moveDown(1.2);
  if (doc.y > doc.page.height - 190) doc.addPage();
  const colW = (width - 32) / 2;
  const top = doc.y;
  doc.font("b").fontSize(9).fillColor(DARK).text("EL PROVEEDOR", M, top, { width: colW });
  doc.font("r").fontSize(9).fillColor(TEXT).text(s.razonSocial || emitter, M, doc.y + 2, { width: colW });
  if (s.rnc) doc.fillColor(MUTED).text(formatTaxId(s.rnc), M, doc.y, { width: colW });
  doc.fillColor(MUTED).text(evidence?.providerSigns ? "Firmado digitalmente con su certificado" : "Firma digital al cerrar el contrato", M, doc.y + 4, { width: colW });
  const right = M + colW + 32;
  doc.font("b").fontSize(9).fillColor(DARK).text("EL CLIENTE", right, top, { width: colW });
  if (evidence) {
    doc.font("r").fontSize(9).fillColor(TEXT).text(evidence.signerName, right, doc.y + 2, { width: colW });
    doc.fillColor(MUTED).text(`Aceptado electrónicamente el ${fmt(evidence.acceptedAt)}`, right, doc.y, { width: colW });
    doc.text(`Correo verificado: ${evidence.email}`, right, doc.y, { width: colW });
  } else {
    doc.font("r").fontSize(9).fillColor(MUTED).text("Aceptación electrónica con código de un solo uso (ver cláusula de aceptación).", right, doc.y + 2, { width: colW });
  }

  // Hoja de evidencia de la aceptación.
  if (evidence) {
    doc.addPage();
    doc.font("b").fontSize(15).fillColor(DARK).text("Constancia de aceptación electrónica", M, doc.page.margins.top);
    doc.font("r").fontSize(9.5).fillColor(MUTED).text(`Documento ${legalNumber(number)} · ${title}`, { width });
    doc.moveDown(1);
    const rows: [string, string][] = [
      ["Aceptado por", evidence.signerName],
      ["Correo verificado", `${evidence.email} (código de un solo uso enviado a ese correo y confirmado)`],
      ["Fecha y hora", fmt(evidence.acceptedAt)],
      ["Dirección IP", evidence.ip ?? "—"],
      ["Dispositivo", evidence.userAgent ?? "—"],
      ["Huella SHA-256 del contrato aceptado", evidence.originalHash],
      ["Texto aceptado", evidence.acceptedText],
      ["Firma de EL PROVEEDOR", evidence.providerSigns ? `Firma digital de ${evidence.providerName} sobre este PDF completo (contrato y constancia). Cualquier cambio posterior invalida la firma.` : "Este PDF no lleva firma digital del proveedor."],
    ];
    for (const [k, v] of rows) {
      const y = doc.y;
      doc.font("m").fontSize(8.5).fillColor(MUTED).text(k, M, y, { width: 150 });
      const h1 = doc.y;
      doc.font(k.startsWith("Huella") ? "m" : "r").fontSize(9).fillColor(TEXT).text(v, M + 160, y, { width: width - 160 });
      doc.y = Math.max(h1, doc.y) + 6;
      doc.moveTo(M, doc.y - 3).lineTo(M + width, doc.y - 3).lineWidth(0.5).strokeColor(LINE).stroke();
    }
    doc.moveDown(0.8);
    doc.font("b").fontSize(10).fillColor(DARK).text("Bitácora", M, doc.y);
    doc.moveDown(0.3);
    for (const e of evidence.events) {
      if (doc.y > doc.page.height - 90) doc.addPage();
      const y = doc.y;
      doc.font("r").fontSize(8.2).fillColor(MUTED).text(fmt(e.at), M, y, { width: 190 });
      const h1 = doc.y;
      doc.fillColor(TEXT).text(e.text, M + 200, y, { width: width - 200 });
      doc.y = Math.max(h1, doc.y) + 3;
    }
    doc.moveDown(1);
    if (evidence.verifyUrl) {
      // Verificación en línea con QR, como el de la DGII en las facturas.
      if (doc.y > doc.page.height - 190) doc.addPage();
      const top = doc.y;
      const qr = await QRCode.toBuffer(evidence.verifyUrl, { margin: 0, width: 360, errorCorrectionLevel: "M", color: { dark: DARK, light: "#ffffff" } });
      doc.roundedRect(M, top, width, 118, 8).fill(SOFT);
      doc.roundedRect(M + 12, top + 12, 94, 94, 6).fill("#ffffff");
      doc.image(qr, M + 17, top + 17, { width: 84, height: 84 });
      const tx = M + 122;
      doc.font("b").fontSize(10.5).fillColor(DARK).text("Verifique este contrato en línea", tx, top + 16, { width: width - 134 });
      doc
        .font("r")
        .fontSize(8.5)
        .fillColor(TEXT)
        .text("Escanee el código o abra el enlace para ver su estado (aceptado o anulado), las partes, la fecha de aceptación y las huellas SHA-256. En esa página también puede subir su copia en PDF y comprobar que no cambió.", tx, doc.y + 4, { width: width - 134, lineGap: 1.5 });
      doc.font("m").fontSize(8).fillColor(DARK).text(evidence.verifyUrl, tx, doc.y + 6, { width: width - 134, link: evidence.verifyUrl });
      doc.y = top + 128;
    }
    doc
      .font("r")
      .fontSize(7.8)
      .fillColor(MUTED)
      .text("La firma digital de EL PROVEEDOR se ve en el panel de firmas de Adobe Acrobat u otro lector de PDF.", M, doc.y, { width });
  }

  // Encabezado y pie en cada página.
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    const oldBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    if (logoImg) doc.image(logoImg, M, 34, { height: 26 });
    doc.font("m").fontSize(8.5).fillColor(DARK).text(emitter, M + (logoImg ? 34 : 0), 38, { width: 260, lineBreak: false });
    doc.font("r").fontSize(8).fillColor(MUTED).text(legalNumber(number), M, 40, { width, align: "right", lineBreak: false });
    doc.moveTo(M, 70).lineTo(doc.page.width - M, 70).lineWidth(0.5).strokeColor(LINE).stroke();
    doc.font("r").fontSize(7.5).fillColor(MUTED).text(`${legalNumber(number)} · ${title} · Página ${i + 1} de ${range.count}`, M, doc.page.height - 44, { width, align: "center", lineBreak: false });
    if (draft) {
      doc.save().rotate(-35, { origin: [doc.page.width / 2, doc.page.height / 2] });
      doc.font("b").fontSize(90).fillColor("#c62828").opacity(0.07).text("BORRADOR", 0, doc.page.height / 2 - 50, { width: doc.page.width, align: "center", lineBreak: false });
      doc.restore().opacity(1);
    }
    doc.page.margins.bottom = oldBottom;
  }
  doc.end();
  return done;
}
