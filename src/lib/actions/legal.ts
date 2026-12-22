"use server";

import { randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import type { LegalField } from "@/db/schema";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { newId, sha256Hex } from "@/lib/crypto";
import { env } from "@/lib/env";
import { storeFile } from "@/lib/files/storage";
import { sendMail } from "@/lib/mail";
import { loadContext, logLegal, nextLegalNumber, renderBody } from "@/lib/legal/documents";
import { contractPdf, legalNumber } from "@/lib/legal/pdf";
import { missingFields, placeholders } from "@/lib/legal/template";
import { brandedEmail } from "@/lib/mail/branded";

export type LegalState = { error?: string; ok?: boolean; id?: string; link?: string } | undefined;

const docInput = z.object({
  id: z.string().optional(),
  templateId: z.string().min(1, "Elige una plantilla."),
  clientId: z.string().nullable().optional(),
  projectId: z.string().nullable().optional(),
  title: z.string().trim().min(2, "Ponle un título.").max(200),
  data: z.record(z.string(), z.string().max(8000)),
});
export type LegalDocPayload = z.input<typeof docInput>;

/** Guarda un borrador: el texto se arma con la plantilla, el cliente, el proyecto y el cuestionario. */
export async function saveLegalDocument(payload: LegalDocPayload): Promise<LegalState> {
  const { user } = await authorize("legal.manage");
  const parsed = docInput.safeParse(payload);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos no válidos." };
  const input = parsed.data;
  const d = db();
  const [t] = await d.select().from(schema.legalTemplates).where(eq(schema.legalTemplates.id, input.templateId)).limit(1);
  if (!t) return { error: "Esa plantilla ya no existe." };
  if (input.id) {
    const [cur] = await d.select().from(schema.legalDocuments).where(eq(schema.legalDocuments.id, input.id)).limit(1);
    if (!cur) return { error: "Documento no encontrado." };
    if (cur.status !== "draft") return { error: "Solo se pueden cambiar borradores. Anúlalo y crea otro." };
  }
  const { ctx } = await loadContext(input.clientId, input.projectId);
  const body = renderBody(t, ctx, input.data);
  const values = { templateId: t.id, clientId: input.clientId || null, projectId: input.projectId || null, title: input.title, data: input.data, body };
  let id = input.id;
  if (id) {
    await d.update(schema.legalDocuments).set(values).where(eq(schema.legalDocuments.id, id));
    await logLegal(id, "edited");
  } else {
    id = newId();
    await d.insert(schema.legalDocuments).values({ id, number: await nextLegalNumber(), ...values, createdBy: user.id });
    await logLegal(id, "created", t.name);
  }
  await recordActivity({ actorId: user.id, verb: input.id ? "update" : "create", entityType: "legal", entityId: id, projectId: values.projectId, summary: `${input.id ? "Editó" : "Creó"} el documento legal «${input.title}»` });
  revalidatePath("/legal");
  return { ok: true, id };
}

const sendInput = z.object({
  id: z.string(),
  signerName: z.string().trim().min(3, "Escribe el nombre de quien acepta.").max(150),
  signerEmail: z.string().trim().email("Correo no válido."),
  signerPhone: z.string().trim().max(40).optional(),
  days: z.coerce.number().int().min(1).max(60).default(7),
  sendEmail: z.boolean().default(true),
});

/**
 * Congela el contrato: arma el PDF, guarda su huella y crea un enlace único con vencimiento.
 * Con sendEmail, se lo manda al cliente desde tu correo; el enlace también sirve para WhatsApp.
 */
export async function sendLegalDocument(payload: z.input<typeof sendInput>): Promise<LegalState> {
  const { user } = await authorize("legal.manage");
  const parsed = sendInput.safeParse(payload);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos no válidos." };
  const input = parsed.data;
  const d = db();
  const [doc] = await d.select().from(schema.legalDocuments).where(eq(schema.legalDocuments.id, input.id)).limit(1);
  if (!doc) return { error: "Documento no encontrado." };
  if (doc.status === "signed" || doc.status === "void") return { error: "Este documento ya está cerrado." };
  const [t] = doc.templateId ? await d.select().from(schema.legalTemplates).where(eq(schema.legalTemplates.id, doc.templateId)).limit(1) : [];
  const missing = t ? missingFields(t.fields, doc.data) : [];
  if (missing.length) return { error: `Faltan datos: ${missing.join(", ")}.` };
  if (doc.body.includes("__________")) return { error: "El contrato tiene espacios en blanco. Completa los datos del cliente o del cuestionario antes de enviarlo." };

  const { s } = await loadContext(doc.clientId, doc.projectId);
  let pdfKey = doc.pdfKey;
  let pdfHash = doc.pdfHash;
  if (!pdfKey || doc.status === "draft") {
    const pdf = await contractPdf({ number: doc.number, title: doc.title, body: doc.body, settings: s });
    pdfKey = `legal/${doc.id}/${legalNumber(doc.number)}-enviado.pdf`;
    pdfHash = await storeFile(pdfKey, pdf);
  }
  // Un solo enlace vivo por documento.
  await d.update(schema.legalSignatures).set({ revokedAt: new Date() }).where(and(eq(schema.legalSignatures.documentId, doc.id), isNull(schema.legalSignatures.revokedAt), isNull(schema.legalSignatures.signedAt)));
  const token = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + input.days * 86_400_000);
  await d.insert(schema.legalSignatures).values({ id: newId(), documentId: doc.id, tokenHash: sha256Hex(token), email: input.signerEmail.toLowerCase(), expiresAt });
  await d
    .update(schema.legalDocuments)
    .set({ status: "sent", pdfKey, pdfHash, signerName: input.signerName, signerEmail: input.signerEmail.toLowerCase(), signerPhone: input.signerPhone || null, sentAt: new Date(), expiresAt })
    .where(eq(schema.legalDocuments.id, doc.id));
  const link = `${env().APP_URL}/f/${token}`;
  await logLegal(doc.id, "link", `Para ${input.signerEmail}, vence el ${expiresAt.toISOString().slice(0, 10)}`);

  if (input.sendEmail) {
    const who = s.nombreComercial || s.razonSocial || "Matrix";
    try {
      const until = new Intl.DateTimeFormat("es-DO", { dateStyle: "long", timeZone: "America/Santo_Domingo" }).format(expiresAt);
      const mail = await brandedEmail({
        preheader: `${who} te envió «${doc.title}» para revisarlo y aceptarlo.`,
        eyebrow: "Contrato para aceptar",
        illustration: "contrato",
        meta: ["Documento", legalNumber(doc.number)],
        steps: {
          title: "Cómo aceptarlo",
          items: ["Abre el contrato con el botón y léelo con calma.", `Pulsa **«Enviarme el código»**: te llegará un código de 6 dígitos a ${input.signerEmail}.`, "Escribe el código y tu nombre, marca la casilla y pulsa **«Acepto el contrato»**.", "Recibirás tu copia en PDF con la constancia de aceptación."],
        },
        title: doc.title,
        blocks: [
          { kind: "p", text: `Hola ${input.signerName.split(" ")[0]},` },
          { kind: "p", text: `Te enviamos el contrato **${doc.title}** para que lo revises y, si estás de acuerdo, lo aceptes en línea. No necesitas imprimir ni firmar a mano.` },
          { kind: "button", label: "Revisar y aceptar el contrato", href: link },
          { kind: "details", rows: [["Documento", legalNumber(doc.number)], ["Enviado a", input.signerEmail], ["Disponible hasta", until]] },
          { kind: "note", text: `Al aceptar te pediremos un código de 6 dígitos que llegará a este mismo correo. Huella SHA-256 del documento: ${pdfHash}` },
        ],
        signoff: "Quedamos atentos a cualquier pregunta.",
      });
      await sendMail(user.id, { to: input.signerEmail, subject: `Contrato para aceptar: ${doc.title}`, ...mail });
      await logLegal(doc.id, "sent", `Correo a ${input.signerEmail}`);
    } catch (e) {
      return { ok: true, id: doc.id, link, error: `Enlace creado, pero el correo no salió: ${e instanceof Error ? e.message : "error"}. Compártelo tú.` };
    }
  }
  await recordActivity({ actorId: user.id, verb: "send", entityType: "legal", entityId: doc.id, projectId: doc.projectId, summary: `Envió a aceptar «${doc.title}» a ${input.signerEmail}` });
  revalidatePath(`/legal/${doc.id}`);
  return { ok: true, id: doc.id, link };
}

/** Anula un documento (no se borra: queda con su bitácora). */
export async function voidLegalDocument(id: string): Promise<LegalState> {
  const { user } = await authorize("legal.manage");
  const d = db();
  const [doc] = await d.select().from(schema.legalDocuments).where(eq(schema.legalDocuments.id, id)).limit(1);
  if (!doc) return { error: "Documento no encontrado." };
  if (doc.status === "void") return { ok: true };
  await d.update(schema.legalSignatures).set({ revokedAt: new Date() }).where(and(eq(schema.legalSignatures.documentId, id), isNull(schema.legalSignatures.revokedAt)));
  await d.update(schema.legalDocuments).set({ status: "void", voidedAt: new Date() }).where(eq(schema.legalDocuments.id, id));
  await logLegal(id, "void");
  await recordActivity({ actorId: user.id, verb: "void", entityType: "legal", entityId: id, projectId: doc.projectId, summary: `Anuló el documento «${doc.title}»` });
  revalidatePath(`/legal/${id}`);
  return { ok: true };
}

/** Borra un borrador que nunca se envió. */
export async function deleteLegalDraft(id: string): Promise<LegalState> {
  const { user } = await authorize("legal.manage");
  const d = db();
  const [doc] = await d.select().from(schema.legalDocuments).where(eq(schema.legalDocuments.id, id)).limit(1);
  if (!doc) return { ok: true };
  if (doc.status !== "draft" || doc.sentAt) return { error: "Solo se borran borradores que no se han enviado. Anúlalo." };
  await d.delete(schema.legalEvents).where(eq(schema.legalEvents.documentId, id));
  await d.delete(schema.legalDocuments).where(eq(schema.legalDocuments.id, id));
  await recordActivity({ actorId: user.id, verb: "delete", entityType: "legal", entityId: id, projectId: doc.projectId, summary: `Borró el borrador «${doc.title}»` });
  revalidatePath("/legal");
  return { ok: true };
}

const fieldSchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]*$/, "Clave de campo no válida (minúsculas, números y _)."),
  label: z.string().min(1),
  type: z.enum(["text", "textarea", "number", "money", "date", "select", "email"]),
  step: z.string().min(1),
  required: z.boolean().optional(),
  help: z.string().optional(),
  options: z.array(z.string()).optional(),
  default: z.string().optional(),
  source: z.string().optional(),
});
const templateInput = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(3).max(150),
  description: z.string().trim().max(500).optional(),
  body: z.string().min(20, "El texto del contrato está vacío.").max(60_000),
  fields: z.string(),
  active: z.boolean().default(true),
});

/** Guarda una plantilla: el texto con {{campos}} y el cuestionario en JSON. */
export async function saveLegalTemplate(payload: z.input<typeof templateInput>): Promise<LegalState> {
  const { user } = await authorize("legal.manage");
  const parsed = templateInput.safeParse(payload);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos no válidos." };
  let fields: LegalField[];
  try {
    fields = z.array(fieldSchema).parse(JSON.parse(parsed.data.fields)) as LegalField[];
  } catch (e) {
    return { error: e instanceof z.ZodError ? (e.issues[0]?.message ?? "Cuestionario no válido.") : "El cuestionario no es un JSON válido." };
  }
  const keys = new Set(fields.map((f) => f.key));
  if (keys.size !== fields.length) return { error: "Hay campos con la misma clave." };
  const unknown = placeholders(parsed.data.body).filter((k) => !k.includes(".") && !keys.has(k) && k !== "hoy");
  if (unknown.length) return { error: `El texto usa campos que no están en el cuestionario: ${unknown.join(", ")}.` };
  const d = db();
  const values = { name: parsed.data.name, description: parsed.data.description || null, body: parsed.data.body, fields, active: parsed.data.active };
  let id = parsed.data.id;
  if (id) await d.update(schema.legalTemplates).set(values).where(eq(schema.legalTemplates.id, id));
  else {
    id = newId();
    await d.insert(schema.legalTemplates).values({ id, ...values, createdBy: user.id });
  }
  await recordActivity({ actorId: user.id, verb: parsed.data.id ? "update" : "create", entityType: "legal_template", entityId: id, summary: `Guardó la plantilla legal «${values.name}»` });
  revalidatePath("/legal");
  return { ok: true, id };
}

/** Copia una plantilla para adaptarla sin tocar la original. */
export async function duplicateLegalTemplate(id: string): Promise<LegalState> {
  const { user } = await authorize("legal.manage");
  const d = db();
  const [t] = await d.select().from(schema.legalTemplates).where(eq(schema.legalTemplates.id, id)).limit(1);
  if (!t) return { error: "Plantilla no encontrada." };
  const copy = newId();
  await d.insert(schema.legalTemplates).values({ id: copy, name: `${t.name.replace(/ \(DEMO\)$/, "")} (copia)`.slice(0, 150), description: t.description, body: t.body, fields: t.fields, demo: false, active: true, createdBy: user.id });
  revalidatePath("/legal");
  return { ok: true, id: copy };
}
