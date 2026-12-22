"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { newId, sha256Hex } from "@/lib/crypto";
import { env } from "@/lib/env";
import { seal } from "@/lib/vault";
import { sendMail } from "@/lib/mail";
import { brandedEmail } from "@/lib/mail/branded";
import { getBillingSettings } from "@/lib/billing/settings";
import { cleanFolder } from "@/lib/files/storage";
import { requestLink } from "@/lib/files/requests";
import { toActionError } from "./result";

type Result = { ok?: boolean; id?: string; link?: string; error?: string };
const fail = (e: unknown): Result => ({ error: toActionError(e)?.error ?? "No se pudo completar" });

const createSchema = z.object({
  projectId: z.string().min(1),
  title: z.string().trim().min(2, "Ponle un título").max(200),
  items: z.string().max(5000).default(""),
  message: z.string().trim().max(3000).default(""),
  recipientName: z.string().trim().max(150).default(""),
  recipientEmail: z.union([z.literal(""), z.string().trim().toLowerCase().email("Correo no válido")]).default(""),
  days: z.coerce.number().int().min(1).max(90).default(14),
  folder: z.string().max(200).default(""),
  sendEmail: z.boolean().default(true),
});

const longDate = (d: Date) => new Intl.DateTimeFormat("es-DO", { dateStyle: "long", timeZone: "America/Santo_Domingo" }).format(d);

async function requestMail(r: typeof schema.fileRequests.$inferSelect, link: string) {
  const s = await getBillingSettings();
  const who = s.nombreComercial || s.razonSocial || "Matrix";
  const first = r.recipientName?.split(" ")[0];
  return brandedEmail({
    preheader: `${who} te pide ${r.items.length ? `${r.items.length} documento${r.items.length === 1 ? "" : "s"}` : "unos documentos"}: ${r.title}.`,
    eyebrow: "Documentos solicitados",
    illustration: "documentos",
    meta: ["Disponible hasta", longDate(r.expiresAt)],
    title: r.title,
    blocks: [
      { kind: "p", text: first ? `Hola ${first},` : "Hola," },
      { kind: "p", text: r.message?.trim() || `Para continuar necesitamos que nos envíes los documentos de la lista. Puedes subirlos desde el celular o la computadora, sin crear cuenta.` },
      { kind: "button", label: "Subir los documentos", href: link },
      { kind: "details", rows: [["Solicitud", r.title], ...(r.recipientEmail ? ([["Enviado a", r.recipientEmail]] as [string, string][]) : []), ["Disponible hasta", longDate(r.expiresAt)]] },
      { kind: "note", text: "El enlace es solo para ti: no lo reenvíes. Los archivos llegan directo a nuestro sistema de forma privada." },
    ],
    steps: r.items.length ? { title: "Lo que necesitamos", items: r.items } : undefined,
    signoff: "Gracias por tu ayuda.",
  });
}

/** Crea la solicitud y su enlace; si hay correo y se pide, se lo envía al cliente. */
export async function createFileRequest(raw: z.input<typeof createSchema>): Promise<Result> {
  try {
    const { user } = await authorize("projects.edit");
    const input = createSchema.parse(raw);
    if (input.sendEmail && !input.recipientEmail) return { error: "Escribe el correo del cliente para enviarle el enlace, o desmarca «Enviar por correo»." };
    const d = db();
    const [p] = await d.select({ id: schema.projects.id, name: schema.projects.name, slug: schema.projects.slug }).from(schema.projects).where(eq(schema.projects.id, input.projectId)).limit(1);
    if (!p) return { error: "Proyecto no encontrado" };
    const items = [...new Set(input.items.split("\n").map((l) => l.replace(/^[-•*\d.)\s]+/, "").trim().slice(0, 200)).filter(Boolean))].slice(0, 30);
    const token = randomBytes(24).toString("base64url");
    const id = newId();
    const row = {
      id,
      projectId: p.id,
      title: input.title,
      message: input.message || null,
      items,
      recipientName: input.recipientName || null,
      recipientEmail: input.recipientEmail || null,
      folder: cleanFolder(input.folder || `Del cliente/${input.title}`) || "Del cliente",
      tokenHash: sha256Hex(token),
      tokenSealed: seal(token),
      status: "open" as const,
      expiresAt: new Date(Date.now() + input.days * 86_400_000),
      createdBy: user.id,
      sentAt: null,
      viewedAt: null,
      lastUploadAt: null,
      completedAt: null,
      createdAt: new Date(),
    };
    await d.insert(schema.fileRequests).values(row);
    const link = `${env().APP_URL.replace(/\/$/, "")}/s/${token}`;
    await recordActivity({ actorId: user.id, verb: "file_request.created", entityType: "file", projectId: p.id, summary: `Pidió documentos: ${input.title}${input.recipientEmail ? ` a ${input.recipientEmail}` : ""}` });
    revalidatePath(`/proyectos/${p.slug}/archivos`);
    if (input.sendEmail && input.recipientEmail) {
      try {
        await sendMail(user.id, { to: input.recipientEmail, subject: `Documentos solicitados: ${input.title}`, ...(await requestMail(row, link)) });
        await d.update(schema.fileRequests).set({ sentAt: new Date() }).where(eq(schema.fileRequests.id, id));
      } catch (e) {
        return { ok: true, id, link, error: `Enlace creado, pero el correo no salió: ${e instanceof Error ? e.message : "error"}. Cópialo y compártelo tú.` };
      }
    }
    return { ok: true, id, link };
  } catch (e) {
    return fail(e);
  }
}

async function load(id: string) {
  const [r] = await db().select().from(schema.fileRequests).where(eq(schema.fileRequests.id, z.string().min(1).parse(id))).limit(1);
  if (!r) throw new Error("Solicitud no encontrada");
  const [p] = await db().select({ slug: schema.projects.slug }).from(schema.projects).where(eq(schema.projects.id, r.projectId)).limit(1);
  return { r, slug: p?.slug ?? "" };
}

/** Vuelve a enviar el correo con el enlace (si venció, lo extiende 7 días). */
export async function resendFileRequest(id: string): Promise<Result> {
  try {
    const { user } = await authorize("projects.edit");
    const { r, slug } = await load(id);
    if (!r.recipientEmail) return { error: "Esta solicitud no tiene correo. Copia el enlace y compártelo tú." };
    if (r.status === "closed") return { error: "La solicitud está cerrada. Ábrela de nuevo antes de reenviarla." };
    const expiresAt = r.expiresAt.getTime() < Date.now() + 86_400_000 ? new Date(Date.now() + 7 * 86_400_000) : r.expiresAt;
    const link = requestLink(r);
    if (!link) return { error: "No se pudo recuperar el enlace" };
    await sendMail(user.id, { to: r.recipientEmail, subject: `Recordatorio: documentos solicitados — ${r.title}`, ...(await requestMail({ ...r, expiresAt }, link)) });
    await db().update(schema.fileRequests).set({ sentAt: new Date(), expiresAt }).where(eq(schema.fileRequests.id, r.id));
    await recordActivity({ actorId: user.id, verb: "file_request.sent", entityType: "file", projectId: r.projectId, summary: `Reenvió la solicitud «${r.title}» a ${r.recipientEmail}` });
    revalidatePath(`/proyectos/${slug}/archivos`);
    return { ok: true, link };
  } catch (e) {
    return fail(e);
  }
}

/** Cierra el enlace (el cliente ya no puede subir) o lo vuelve a abrir por N días. */
export async function setFileRequestOpen(id: string, openIt: boolean, days = 14): Promise<Result> {
  try {
    const { user } = await authorize("projects.edit");
    const { r, slug } = await load(id);
    await db()
      .update(schema.fileRequests)
      .set(openIt ? { status: "open", expiresAt: new Date(Date.now() + z.number().int().min(1).max(90).parse(days) * 86_400_000) } : { status: "closed" })
      .where(eq(schema.fileRequests.id, r.id));
    await recordActivity({ actorId: user.id, verb: openIt ? "file_request.reopened" : "file_request.closed", entityType: "file", projectId: r.projectId, summary: `${openIt ? "Reabrió" : "Cerró"} la solicitud «${r.title}»` });
    revalidatePath(`/proyectos/${slug}/archivos`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Borra la solicitud (el enlace deja de funcionar). Los archivos recibidos se quedan en Archivos. */
export async function deleteFileRequest(id: string): Promise<Result> {
  try {
    const { user } = await authorize("projects.edit");
    const { r, slug } = await load(id);
    await db().update(schema.files).set({ requestId: null }).where(eq(schema.files.requestId, r.id));
    await db().delete(schema.fileRequests).where(eq(schema.fileRequests.id, r.id));
    await recordActivity({ actorId: user.id, verb: "file_request.deleted", entityType: "file", projectId: r.projectId, summary: `Borró la solicitud «${r.title}» (los archivos se quedan)` });
    revalidatePath(`/proyectos/${slug}/archivos`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
