"use server";

import { randomInt } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { requestMeta } from "@/lib/auth/session";
import { raiseAlert } from "@/lib/alerts";
import { recordActivity } from "@/lib/activity";
import { safeEqual, sha256Hex } from "@/lib/crypto";
import { storeFile } from "@/lib/files/storage";
import { sendMail } from "@/lib/mail";
import { getBillingSettings } from "@/lib/billing/settings";
import { EVENT_TEXT, acceptanceText, eventsOf, finalPdf, logLegal } from "@/lib/legal/documents";
import { legalNumber } from "@/lib/legal/pdf";
import { brandedEmail } from "@/lib/mail/branded";

/**
 * Acciones públicas de la página /f/[token] (sin sesión de Matrix): el cliente pide un código a su correo,
 * lo confirma y acepta el contrato. Todo queda en la bitácora con IP y dispositivo.
 */

export type AcceptState = { error?: string; sent?: boolean; done?: boolean } | undefined;

const MAX_SENDS = 5;
const MAX_ATTEMPTS = 5;
const OTP_MINUTES = 10;

async function byToken(token: string) {
  if (!/^[\w-]{20,64}$/.test(token)) return null;
  const d = db();
  const [sig] = await d.select().from(schema.legalSignatures).where(eq(schema.legalSignatures.tokenHash, sha256Hex(token))).limit(1);
  if (!sig) return null;
  const [doc] = await d.select().from(schema.legalDocuments).where(eq(schema.legalDocuments.id, sig.documentId)).limit(1);
  if (!doc) return null;
  return { sig, doc };
}

function closedReason(sig: { revokedAt: Date | null; expiresAt: Date; signedAt: Date | null }, status: string) {
  if (sig.signedAt || status === "signed") return "Este contrato ya fue aceptado.";
  if (sig.revokedAt || status === "void") return "Este enlace ya no es válido. Pide uno nuevo a quien te lo envió.";
  if (sig.expiresAt.getTime() < Date.now()) return "Este enlace venció. Pide uno nuevo a quien te lo envió.";
  return null;
}

/** Envía el código de un solo uso al correo al que se mandó el contrato. */
export async function requestAcceptCode(token: string): Promise<AcceptState> {
  const found = await byToken(token);
  if (!found) return { error: "Enlace no válido." };
  const { sig, doc } = found;
  const closed = closedReason(sig, doc.status);
  if (closed) return { error: closed };
  if (sig.otpSends >= MAX_SENDS) return { error: "Se pidieron demasiados códigos. Pide un enlace nuevo a quien te lo envió." };
  const meta = await requestMeta();
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db()
    .update(schema.legalSignatures)
    .set({ otpHash: sha256Hex(`${sig.id}:${code}`), otpExpiresAt: new Date(Date.now() + OTP_MINUTES * 60_000), otpAttempts: 0, otpSends: sig.otpSends + 1 })
    .where(eq(schema.legalSignatures.id, sig.id));
  const s = await getBillingSettings();
  const who = s.nombreComercial || s.razonSocial || "Matrix";
  try {
    const mail = await brandedEmail({
      preheader: `Tu código es ${code}. Vence en ${OTP_MINUTES} minutos.`,
      eyebrow: "Código de verificación",
      illustration: "codigo",
      meta: ["Documento", legalNumber(doc.number)],
      title: "Confirma que eres tú",
      blocks: [
        { kind: "p", text: `Usa este código para aceptar el contrato **${doc.title}** (${legalNumber(doc.number)}):` },
        { kind: "code", code, caption: `Vence en ${OTP_MINUTES} minutos · solo sirve una vez` },
        { kind: "note", text: `Si no pediste este código, ignora este correo: nadie puede aceptar el contrato sin él. ${who} nunca te pedirá este código por teléfono.` },
      ],
    });
    await sendMail(doc.createdBy, { to: sig.email, subject: `${code} es tu código para aceptar el contrato`, ...mail });
  } catch {
    return { error: "No se pudo enviar el código. Inténtalo en un momento." };
  }
  await logLegal(doc.id, "otp_sent", `A ${sig.email}`, meta);
  return { sent: true };
}

const acceptInput = z.object({
  token: z.string(),
  code: z.string().trim().regex(/^\d{6}$/, "El código tiene 6 dígitos."),
  name: z.string().trim().min(3, "Escribe tu nombre completo.").max(150),
  agree: z.literal(true, { error: "Marca la casilla para aceptar." }),
});

/** Confirma el código y deja aceptado el contrato: evidencia, PDF final (firmado por el proveedor si hay certificado) y copias. */
export async function acceptContract(payload: z.input<typeof acceptInput>): Promise<AcceptState> {
  const parsed = acceptInput.safeParse(payload);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos no válidos." };
  const input = parsed.data;
  const found = await byToken(input.token);
  if (!found) return { error: "Enlace no válido." };
  const { sig, doc } = found;
  const closed = closedReason(sig, doc.status);
  if (closed) return { error: closed };
  const meta = await requestMeta();
  const d = db();
  if (!sig.otpHash || !sig.otpExpiresAt) return { error: "Primero pide el código." };
  if (sig.otpAttempts >= MAX_ATTEMPTS) return { error: "Demasiados intentos. Pide un código nuevo." };
  if (sig.otpExpiresAt.getTime() < Date.now()) return { error: "El código venció. Pide uno nuevo." };
  if (!safeEqual(sig.otpHash, sha256Hex(`${sig.id}:${input.code}`))) {
    await d.update(schema.legalSignatures).set({ otpAttempts: sig.otpAttempts + 1 }).where(eq(schema.legalSignatures.id, sig.id));
    await logLegal(doc.id, "otp_failed", undefined, meta);
    return { error: "Código incorrecto." };
  }
  if (!doc.pdfHash) return { error: "El contrato no está listo. Avisa a quien te lo envió." };

  const now = new Date();
  const text = acceptanceText(doc.title, doc.number, doc.pdfHash);
  // Se marca primero: si dos clics llegan a la vez, solo uno acepta.
  const res = await d
    .update(schema.legalSignatures)
    .set({ verifiedAt: now, signedAt: now, signedName: input.name, ip: meta.ip, userAgent: meta.userAgent, acceptedText: text, documentHash: doc.pdfHash, otpHash: null })
    .where(and(eq(schema.legalSignatures.id, sig.id), eq(schema.legalSignatures.otpAttempts, sig.otpAttempts)));
  if (!(res[0] as { affectedRows?: number }).affectedRows) return { error: "Inténtalo de nuevo." };
  await logLegal(doc.id, "verified", sig.email, meta);
  await logLegal(doc.id, "accepted", `${input.name} <${sig.email}>`, meta);

  const events = (await eventsOf(doc.id)).map((e) => ({ at: e.at, text: [EVENT_TEXT[e.kind] ?? e.kind, e.detail, e.ip ? `IP ${e.ip}` : null].filter(Boolean).join(" · ") }));
  const { pdf, sealed, signerName } = await finalPdf(doc, {
    signerName: input.name,
    email: sig.email,
    acceptedAt: now,
    ip: meta.ip,
    userAgent: meta.userAgent,
    acceptedText: text,
    originalHash: doc.pdfHash,
    events,
  });
  const key = `legal/${doc.id}/${legalNumber(doc.number)}-aceptado.pdf`;
  const hash = await storeFile(key, pdf);
  await d.update(schema.legalDocuments).set({ status: "signed", signedAt: now, signedPdfKey: key, signedPdfHash: hash, sealed, signerName: input.name }).where(eq(schema.legalDocuments.id, doc.id));
  await logLegal(doc.id, sealed ? "provider_signed" : "provider_sign_failed", sealed ? (signerName ?? undefined) : "Sin certificado disponible");

  // Copias a ambas partes.
  const s = await getBillingSettings();
  const attachment = { filename: `${legalNumber(doc.number)} ${doc.title}.pdf`.replace(/[\\/:*?"<>|]/g, "-"), content: pdf, contentType: "application/pdf" };
  try {
    await sendMail(doc.createdBy, {
      to: sig.email,
      cc: s.correo || undefined,
      subject: `Contrato aceptado: ${doc.title} (${legalNumber(doc.number)})`,
      ...(await brandedEmail({
        preheader: `Tu copia de «${doc.title}» con la constancia de aceptación.`,
        eyebrow: "Contrato aceptado",
        illustration: "aceptado",
        meta: ["Documento", legalNumber(doc.number)],
        steps: { title: "Qué sigue", items: ["Guarda el PDF adjunto: es tu copia del contrato con la constancia de aceptación.", "Escanea el código QR de la última página para verificar el contrato en línea cuando lo necesites.", "Te contactaremos para coordinar los próximos pasos."] },
        title: "¡Gracias! El contrato quedó aceptado",
        blocks: [
          { kind: "p", text: `Hola ${input.name.split(" ")[0]}, adjuntamos tu copia de **${doc.title}** con la constancia de aceptación al final. Guárdala para tus registros.` },
          {
            kind: "details",
            rows: [
              ["Documento", legalNumber(doc.number)],
              ["Aceptado por", input.name],
              ["Fecha", new Intl.DateTimeFormat("es-DO", { dateStyle: "long", timeStyle: "short", timeZone: "America/Santo_Domingo" }).format(now)],
              ["Firma del proveedor", sealed ? "Firma digital con certificado" : "Sin firma digital"],
            ],
          },
          { kind: "note", text: `Huella SHA-256 del contrato aceptado: ${doc.pdfHash}\nHuella SHA-256 de esta copia: ${hash}` },
        ],
        signoff: "Es un gusto trabajar contigo.",
      })),
      attachments: [attachment],
    });
    await logLegal(doc.id, "copies_sent", `${sig.email}${s.correo ? ` y ${s.correo}` : ""}`);
  } catch (e) {
    await logLegal(doc.id, "copies_failed", e instanceof Error ? e.message : undefined);
  }
  await raiseAlert({
    severity: sealed ? "info" : "warning",
    title: `${input.name} aceptó «${doc.title}»`,
    body: sealed ? `${legalNumber(doc.number)} quedó cerrado y firmado con tu certificado.` : `${legalNumber(doc.number)} quedó aceptado, pero sin tu firma digital: revisa el certificado en Facturación › e-CF y DGII.`,
    href: `/legal/${doc.id}`,
    notify: true,
  });
  await recordActivity({ actorId: doc.createdBy, verb: "accept", entityType: "legal", entityId: doc.id, projectId: doc.projectId, summary: `${input.name} aceptó el contrato «${doc.title}»` });
  revalidatePath(`/legal/${doc.id}`);
  return { done: true };
}
