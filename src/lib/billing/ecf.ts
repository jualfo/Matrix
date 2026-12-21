import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import {
  ECF,
  ENVIRONMENT,
  P12Reader,
  Signature,
  Transformer,
  convertECF32ToRFCE,
  generateEcfQRCodeURL,
  generateFcQRCodeURL,
  getCodeSixDigitfromSignature,
} from "dgii-ecf";
import { db, schema } from "@/db";
import type { Invoice } from "@/db/schema";
import { open } from "@/lib/vault";
import { raiseAlert } from "@/lib/alerts";
import { buildEcf, dgiiNow, encfFor, dgiiDate } from "./ecf-xml";
import { getBillingSettings, type BillingSettings } from "./settings";

export class EcfError extends Error {}

const ENV_MAP: Record<BillingSettings["ecfEnvironment"], ENVIRONMENT> = {
  TesteCF: ENVIRONMENT.DEV,
  CerteCF: ENVIRONMENT.CERT,
  eCF: ENVIRONMENT.PROD,
};

function certificate(s: BillingSettings) {
  if (!s.certificate || !s.certificatePassword) throw new EcfError("Sube tu certificado digital (.p12) en Facturación › e-CF y DGII.");
  const reader = new P12Reader(open(s.certificatePassword));
  const certs = reader.getKeyFromStringBase64(open(s.certificate));
  if (!certs.key || !certs.cert) throw new EcfError("No se pudo leer el certificado. ¿La contraseña es correcta?");
  return { ...certs, key: certs.key, cert: certs.cert };
}

/** Lee los datos del .p12 (para validarlo al subirlo). */
export function certificateInfo(p12Base64: string, password: string) {
  const reader = new P12Reader(password);
  const certs = reader.getKeyFromStringBase64(p12Base64);
  if (!certs.key || !certs.cert) throw new EcfError("Certificado o contraseña incorrectos.");
  const info = reader.getCertificateInfoFromBase64(p12Base64);
  return { subject: info.subject, issuer: info.issuer, validTo: info.validTo.toISOString() };
}

/** Prueba la autenticación con la DGII (semilla firmada → token). */
export async function testDgiiAuth() {
  const s = await getBillingSettings();
  const ecf = new ECF(certificate(s), ENV_MAP[s.ecfEnvironment]);
  const token = await ecf.authenticate();
  return { ok: !!token?.token, expires: token?.expira };
}

/** Toma el siguiente e-NCF de la secuencia activa del tipo (con bloqueo de fila). */
async function nextEncf(type: string) {
  return db().transaction(async (tx) => {
    const [seq] = await tx
      .select()
      .from(schema.ecfSequences)
      .where(and(eq(schema.ecfSequences.type, type as Invoice["ecfType"] & string), eq(schema.ecfSequences.active, true)))
      .orderBy(asc(schema.ecfSequences.createdAt))
      .limit(1)
      .for("update");
    if (!seq) throw new EcfError(`No hay secuencia e-NCF activa para el tipo ${type}. Regístrala en Facturación › e-CF y DGII.`);
    if (seq.nextNumber > seq.endNumber) throw new EcfError(`Se agotó la secuencia E${type}. Solicita más en la Oficina Virtual de la DGII.`);
    if (seq.expiresAt < new Date().toISOString().slice(0, 10)) throw new EcfError(`La secuencia E${type} venció el ${seq.expiresAt}.`);
    await tx
      .update(schema.ecfSequences)
      .set({ nextNumber: sql`${schema.ecfSequences.nextNumber} + 1`, active: seq.nextNumber + 1 <= seq.endNumber })
      .where(eq(schema.ecfSequences.id, seq.id));
    return { encf: encfFor(type, seq.nextNumber), expiresAt: seq.expiresAt };
  });
}

/**
 * Emite la factura como e-CF: asigna e-NCF, arma el XML, lo firma con el certificado
 * y lo envía a la DGII. Deja el trackId para consultar el estado después.
 */
export async function emitEcf(invoiceId: string) {
  const d = db();
  const s = await getBillingSettings();
  const [inv] = await d.select().from(schema.invoices).where(eq(schema.invoices.id, invoiceId)).limit(1);
  if (!inv) throw new EcfError("Factura no encontrada.");
  if (!inv.ecfType) throw new EcfError("Elige el tipo de comprobante.");
  if (["accepted", "conditional", "sent"].includes(inv.ecfStatus)) throw new EcfError("Este e-CF ya fue enviado.");
  if (!s.rnc || !s.razonSocial || !s.direccion) throw new EcfError("Completa los datos del emisor (RNC, razón social y dirección).");
  const certs = certificate(s);

  const [client] = await d.select().from(schema.clients).where(eq(schema.clients.id, inv.clientId)).limit(1);
  const lines = await d.select().from(schema.invoiceLines).where(eq(schema.invoiceLines.invoiceId, inv.id)).orderBy(asc(schema.invoiceLines.position));
  if (!client) throw new EcfError("Cliente no encontrado.");
  if (!lines.length) throw new EcfError("La factura no tiene líneas.");
  if (inv.ecfType !== "32" && !client.rnc) throw new EcfError("El cliente necesita RNC o cédula para este tipo de comprobante.");

  let reference: { encf: string; issueDate: string; code: string; reason?: string | null } | undefined;
  if (inv.ecfType === "33" || inv.ecfType === "34") {
    const [ref] = inv.referenceId ? await d.select().from(schema.invoices).where(eq(schema.invoices.id, inv.referenceId)).limit(1) : [];
    if (!ref?.encf) throw new EcfError("La nota debe referirse a una factura con e-NCF.");
    reference = { encf: ref.encf, issueDate: ref.issueDate, code: inv.modificationCode ?? "3", reason: inv.modificationReason };
  }

  // Reutiliza el e-NCF solo si nunca llegó a la DGII (error antes de enviar).
  const assigned = inv.encf && !inv.trackId && inv.ecfStatus === "error" ? { encf: inv.encf, expiresAt: inv.sequenceExpiresAt! } : await nextEncf(inv.ecfType);
  const signedAt = dgiiNow();
  const withholds = client.withholds && ["31", "45"].includes(inv.ecfType);
  const { json, totals } = buildEcf({
    type: inv.ecfType,
    encf: assigned.encf,
    sequenceExpiresAt: assigned.expiresAt,
    issueDate: inv.issueDate,
    dueDate: inv.dueDate,
    currency: inv.currency,
    exchangeRate: inv.exchangeRate,
    lines: lines.map((l) => ({ description: l.description, kind: l.kind, quantity: l.quantity, unitPrice: l.unitPrice, discount: l.discount, itbisRate: l.itbisRate })),
    retentions: { withholds, itbisPct: s.retainItbisPct, isrPct: s.retainIsrPct },
    emitter: s,
    buyer: { rnc: client.rnc, name: client.name, email: client.email, address: client.address, contact: client.contactName },
    signedAt,
    reference,
  });

  await d
    .update(schema.invoices)
    .set({ encf: assigned.encf, sequenceExpiresAt: assigned.expiresAt, signedAt, ecfStatus: "pending", ecfMessages: null })
    .where(eq(schema.invoices.id, inv.id));

  const xml = new Transformer().json2xml(json);
  const signature = new Signature(certs.key, certs.cert);
  const signedXml = signature.signXml(xml, "ECF");
  const securityCode = getCodeSixDigitfromSignature(signedXml) ?? "";
  const env = ENV_MAP[s.ecfEnvironment];
  const totalDop = Math.round(totals.total * (inv.currency === "USD" ? inv.exchangeRate : 1) * 100) / 100;
  const isSummary = inv.ecfType === "32" && totalDop < 250_000;
  const qrUrl = isSummary
    ? generateFcQRCodeURL(s.rnc, assigned.encf, totalDop, securityCode, env)
    : generateEcfQRCodeURL(s.rnc, client.rnc ?? "", assigned.encf, totalDop.toFixed(2), dgiiDate(inv.issueDate), signedAt, securityCode, env);

  await d.update(schema.invoices).set({ signedXml, securityCode, qrUrl }).where(eq(schema.invoices.id, inv.id));

  const api = new ECF(certs, env);
  try {
    await api.authenticate();
    if (isSummary) {
      // Consumo < RD$250,000: se envía el resumen (RFCE) y la DGII responde al momento.
      const rfce = convertECF32ToRFCE(signedXml);
      const signedRfce = signature.signXml(rfce.xml, "RFCE");
      const res = await api.sendSummary(signedRfce, `${s.rnc}${assigned.encf}.xml`);
      const status = res?.estado === "Aceptado" ? "accepted" : res?.estado === "Aceptado Condicional" ? "conditional" : "rejected";
      await d
        .update(schema.invoices)
        .set({ ecfStatus: status, ecfMessages: res?.mensajes ?? null, status: status === "rejected" ? inv.status : "issued" })
        .where(eq(schema.invoices.id, inv.id));
      return { status };
    }
    const res = await api.sendElectronicDocument(signedXml, `${s.rnc}${assigned.encf}.xml`);
    if (!res?.trackId) throw new EcfError(res?.error ?? res?.mensajes?.map((m) => m.valor).join(" · ") ?? "La DGII no devolvió trackId");
    await d.update(schema.invoices).set({ trackId: res.trackId, ecfStatus: "sent", status: "issued" }).where(eq(schema.invoices.id, inv.id));
    return { status: "sent" as const, trackId: res.trackId };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await d
      .update(schema.invoices)
      .set({ ecfStatus: "error", ecfMessages: [{ valor: message.slice(0, 500) }] })
      .where(eq(schema.invoices.id, inv.id));
    throw new EcfError(`La DGII no recibió el comprobante: ${message}`);
  }
}

const TRACK_STATUS: Record<number, Invoice["ecfStatus"]> = { 0: "sent", 1: "accepted", 2: "rejected", 3: "sent", 4: "conditional" };

/** Consulta a la DGII el estado de un e-CF enviado. */
export async function refreshEcfStatus(invoiceId: string) {
  const d = db();
  const [inv] = await d.select().from(schema.invoices).where(eq(schema.invoices.id, invoiceId)).limit(1);
  if (!inv?.trackId) return inv?.ecfStatus;
  const s = await getBillingSettings();
  const api = new ECF(certificate(s), ENV_MAP[s.ecfEnvironment]);
  await api.authenticate();
  const res = await api.statusTrackId(inv.trackId);
  if (!res) return inv.ecfStatus;
  const status = TRACK_STATUS[res.codigo] ?? inv.ecfStatus;
  await d.update(schema.invoices).set({ ecfStatus: status, ecfMessages: res.mensajes ?? null }).where(eq(schema.invoices.id, inv.id));
  if (status === "rejected" && inv.ecfStatus !== "rejected") {
    await raiseAlert({
      severity: "critical",
      title: `La DGII rechazó el ${inv.encf}`,
      body: (res.mensajes ?? []).map((m) => m.valor).join("\n"),
      href: `/facturacion/${inv.id}`,
      event: "ecf.rejected",
      notify: true,
    });
  }
  return status;
}
