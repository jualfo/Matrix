import "server-only";
import { and, asc, desc, eq, gte, inArray, max } from "drizzle-orm";
import { db, schema } from "@/db";
import type { LegalDocument, LegalField, LegalTemplate } from "@/db/schema";
import { newId, sha256Hex } from "@/lib/crypto";
import { env } from "@/lib/env";
import { requestMeta } from "@/lib/auth/session";
import { todayLocal } from "@/lib/dates";
import { getBillingSettings, type BillingSettings } from "@/lib/billing/settings";
import { open } from "@/lib/vault";
import { readStored } from "@/lib/files/storage";
import { DEMO_TEMPLATES } from "./demo-templates";
import { contractPdf, legalNumber, type Evidence } from "./pdf";
import { signerFromP12, signPdf, type Signer } from "./sign-pdf";
import { fillTemplate, type LegalContext } from "./template";
import { baseContext } from "./context";
export { baseContext, prefill } from "./context";

/** Si no hay plantillas, carga las DEMO (una sola vez). */
export async function ensureDemoTemplates() {
  const d = db();
  const [one] = await d.select({ id: schema.legalTemplates.id }).from(schema.legalTemplates).limit(1);
  if (one) return;
  await d.insert(schema.legalTemplates).values(DEMO_TEMPLATES.map((t) => ({ id: newId(), ...t, demo: true })));
}

export async function listTemplates(all = false) {
  await ensureDemoTemplates();
  const rows = await db().select().from(schema.legalTemplates).orderBy(asc(schema.legalTemplates.name));
  return all ? rows : rows.filter((t) => t.active);
}

export async function loadContext(clientId?: string | null, projectId?: string | null) {
  const d = db();
  const [s, client, project] = await Promise.all([
    getBillingSettings(),
    clientId ? d.select().from(schema.clients).where(eq(schema.clients.id, clientId)).limit(1).then((r) => r[0] ?? null) : null,
    projectId ? d.select().from(schema.projects).where(eq(schema.projects.id, projectId)).limit(1).then((r) => r[0] ?? null) : null,
  ]);
  return { s, client, project, ctx: baseContext(s, client, project, todayLocal()) };
}

/** Texto final del documento con los datos del cuestionario. */
export function renderBody(t: Pick<LegalTemplate, "body" | "fields">, ctx: LegalContext, data: Record<string, string>) {
  return fillTemplate(t.body, { ...ctx, ...data }, t.fields);
}

export async function nextLegalNumber() {
  const [r] = await db().select({ n: max(schema.legalDocuments.number) }).from(schema.legalDocuments);
  return (r?.n ?? 0) + 1;
}

export async function logLegal(documentId: string, kind: string, detail?: string, meta: { ip?: string | null; userAgent?: string | null } = {}) {
  await db()
    .insert(schema.legalEvents)
    .values({ id: newId(), documentId, kind, detail: detail?.slice(0, 500) ?? null, ip: meta.ip ?? null, userAgent: meta.userAgent?.slice(0, 400) ?? null });
}

export const EVENT_TEXT: Record<string, string> = {
  created: "Documento creado",
  edited: "Documento editado",
  sent: "Enviado a aceptar",
  link: "Enlace de aceptación creado",
  viewed: "El cliente abrió el contrato",
  otp_sent: "Código de un solo uso enviado",
  otp_failed: "Código incorrecto",
  verified: "Correo verificado con el código",
  accepted: "El cliente aceptó el contrato",
  provider_signed: "Firmado digitalmente por EL PROVEEDOR",
  provider_sign_failed: "No se pudo firmar con el certificado del proveedor",
  copies_sent: "Copias enviadas a ambas partes",
  copies_failed: "No se pudieron enviar las copias",
  revoked: "Enlace anulado",
  void: "Documento anulado",
};

export async function eventsOf(documentId: string) {
  return db().select().from(schema.legalEvents).where(eq(schema.legalEvents.documentId, documentId)).orderBy(asc(schema.legalEvents.at));
}

/** Certificado del proveedor (el .p12 de Facturación), o null si no hay o no abre. */
export async function providerSigner(s?: BillingSettings): Promise<Signer | null> {
  const settings = s ?? (await getBillingSettings());
  if (!settings.certificate || !settings.certificatePassword) return null;
  try {
    return signerFromP12(open(settings.certificate), open(settings.certificatePassword));
  } catch (e) {
    console.error("[legal] certificado", e);
    return null;
  }
}

/** PDF final: contrato + constancia de aceptación, firmado por EL PROVEEDOR si su certificado está disponible. */
export async function finalPdf(doc: LegalDocument, evidence: Omit<Evidence, "providerSigns" | "providerName">) {
  const s = await getBillingSettings();
  const signer = await providerSigner(s);
  const verifyUrl = `${env().APP_URL.replace(/\/$/, "")}/v/${doc.id}`;
  const base = await contractPdf({ number: doc.number, title: doc.title, body: doc.body, settings: s, evidence: { ...evidence, verifyUrl, providerSigns: !!signer, providerName: signer?.name ?? "" } });
  if (!signer) return { pdf: base, sealed: false, signerName: null as string | null };
  try {
    const pdf = signPdf(base, signer, { reason: `Contrato ${doc.title} aceptado por ${evidence.signerName}`, location: "Santo Domingo, República Dominicana", contact: s.correo ?? undefined });
    return { pdf, sealed: true, signerName: signer.name };
  } catch (e) {
    console.error("[legal] firma PDF", e);
    // Sin firma digital el PDF sigue siendo válido como constancia; se indica en la hoja de evidencia.
    const plain = await contractPdf({ number: doc.number, title: doc.title, body: doc.body, settings: s, evidence: { ...evidence, verifyUrl, providerSigns: false, providerName: "" } });
    return { pdf: plain, sealed: false, signerName: null };
  }
}

export async function documentsFor(filter: { projectId?: string; clientId?: string } = {}) {
  const d = db();
  const base = d.select().from(schema.legalDocuments);
  const rows = filter.projectId
    ? await base.where(eq(schema.legalDocuments.projectId, filter.projectId)).orderBy(desc(schema.legalDocuments.number))
    : filter.clientId
      ? await base.where(eq(schema.legalDocuments.clientId, filter.clientId)).orderBy(desc(schema.legalDocuments.number))
      : await base.orderBy(desc(schema.legalDocuments.number));
  const clientIds = [...new Set(rows.map((r) => r.clientId).filter((x): x is string => !!x))];
  const projectIds = [...new Set(rows.map((r) => r.projectId).filter((x): x is string => !!x))];
  const [clients, projects] = await Promise.all([
    clientIds.length ? d.select({ id: schema.clients.id, name: schema.clients.name }).from(schema.clients).where(inArray(schema.clients.id, clientIds)) : [],
    projectIds.length ? d.select({ id: schema.projects.id, name: schema.projects.name, slug: schema.projects.slug }).from(schema.projects).where(inArray(schema.projects.id, projectIds)) : [],
  ]);
  const cm = new Map(clients.map((c) => [c.id, c.name]));
  const pm = new Map(projects.map((p) => [p.id, p]));
  return rows.map((r) => ({ ...r, clientName: r.clientId ? (cm.get(r.clientId) ?? null) : null, project: r.projectId ? (pm.get(r.projectId) ?? null) : null }));
}

export const readLegalFile = (key: string) => readStored(key);

/** Texto exacto que acepta el cliente; queda en la evidencia. */
export const acceptanceText = (title: string, number: number, hash: string) =>
  `He leído el contrato «${title}» (${legalNumber(number)}, huella SHA-256 ${hash}) y lo acepto con todas sus cláusulas, incluida la de aceptación electrónica.`;

export const STATUS_LABEL: Record<LegalDocument["status"], string> = { draft: "Borrador", sent: "Esperando aceptación", signed: "Aceptado", void: "Anulado" };
export const STATUS_TONE: Record<LegalDocument["status"], "neutral" | "warning" | "success" | "danger"> = { draft: "neutral", sent: "warning", signed: "success", void: "danger" };

/** Abre un enlace de aceptación: valida el token y deja en la bitácora una apertura por cada 10 minutos. */
export async function openAcceptLink(token: string) {
  const d = db();
  const [sig] = /^[\w-]{20,64}$/.test(token) ? await d.select().from(schema.legalSignatures).where(eq(schema.legalSignatures.tokenHash, sha256Hex(token))).limit(1) : [];
  const [doc] = sig ? await d.select().from(schema.legalDocuments).where(eq(schema.legalDocuments.id, sig.documentId)).limit(1) : [];
  if (!sig || !doc) return { closed: "Este enlace no es válido." as string, sig: null, doc: null };
  if (doc.status === "void" || sig.revokedAt) return { closed: "Este enlace ya no es válido. Pide uno nuevo a quien te lo envió.", sig: null, doc: null };
  if (!sig.signedAt && sig.expiresAt.getTime() < Date.now()) return { closed: "Este enlace venció. Pide uno nuevo a quien te lo envió.", sig: null, doc: null };
  // Ya aceptado: el enlace sirve 30 días más para ver y bajar la copia (igual que /f/<token>/pdf); luego se cierra.
  if (sig.signedAt && Date.now() - sig.signedAt.getTime() > 30 * 86_400_000) return { closed: "Este enlace venció. Si necesitas otra copia del contrato, pídesela a quien te lo envió.", sig: null, doc: null };
  if (!sig.signedAt) {
    const [recent] = await d
      .select({ id: schema.legalEvents.id })
      .from(schema.legalEvents)
      .where(and(eq(schema.legalEvents.documentId, doc.id), eq(schema.legalEvents.kind, "viewed"), gte(schema.legalEvents.at, new Date(Date.now() - 600_000))))
      .orderBy(desc(schema.legalEvents.at))
      .limit(1);
    if (!recent) await logLegal(doc.id, "viewed", undefined, await requestMeta());
  }
  return { closed: null, sig, doc };
}
