import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import type { FileRequest } from "@/db/schema";
import { sha256Hex } from "@/lib/crypto";
import { env } from "@/lib/env";
import { open } from "@/lib/vault";

/**
 * Solicitudes de documentos: Julio pide documentos a un cliente y le envía un enlace público
 * (/s/<token>, único, vence) donde los sube. Caen en Archivos del proyecto, en la carpeta de la solicitud.
 */

export const REQUEST_MAX_FILES = 60;
export const OTHER_ITEM = "";

/** Tipos que el cliente puede subir: documentos, imágenes, hojas de cálculo, comprimidos. Nada ejecutable ni HTML. */
const ALLOWED_EXT = /\.(pdf|png|jpe?g|webp|heic|heif|gif|tiff?|bmp|docx?|xlsx?|csv|pptx?|odt|ods|odp|rtf|txt|zip|rar|7z|xml|json|mp4|mov|mp3|m4a|wav)$/i;
export function allowedUpload(name: string) {
  return ALLOWED_EXT.test(name);
}
export const ALLOWED_HINT = "PDF, imágenes, Word, Excel, PowerPoint, ZIP, texto, audio o video";

export const STATUS_LABEL: Record<FileRequest["status"], string> = { open: "Esperando", completed: "Recibido", closed: "Cerrada" };

export function requestLink(r: Pick<FileRequest, "tokenSealed">) {
  try {
    return `${env().APP_URL.replace(/\/$/, "")}/s/${open(r.tokenSealed)}`;
  } catch {
    return null;
  }
}

export const isExpired = (r: Pick<FileRequest, "expiresAt">, now = Date.now()) => r.expiresAt.getTime() < now;

/** Estado que ve Julio: cerrada, vencida, recibida o esperando. */
export function requestState(r: Pick<FileRequest, "status" | "expiresAt">, now = Date.now()): { label: string; tone: "neutral" | "success" | "info" | "warning" | "danger" } {
  if (r.status === "closed") return { label: "Cerrada", tone: "neutral" };
  if (r.status === "completed") return { label: "Recibido", tone: "success" };
  if (isExpired(r, now)) return { label: "Vencida", tone: "warning" };
  return { label: "Esperando", tone: "info" };
}

export function uploadsFor(requestIds: string[]) {
  if (!requestIds.length) return Promise.resolve([] as (typeof schema.files.$inferSelect)[]);
  return db().select().from(schema.files).where(inArray(schema.files.requestId, requestIds)).orderBy(asc(schema.files.createdAt));
}

/** Abre el enlace público. Mientras esté abierta y sin vencer se puede subir; si ya se recibió, se puede seguir añadiendo hasta que venza. */
export async function openRequestLink(token: string) {
  const d = db();
  const [req] = /^[\w-]{20,64}$/.test(token) ? await d.select().from(schema.fileRequests).where(eq(schema.fileRequests.tokenHash, sha256Hex(token))).limit(1) : [];
  if (!req) return { closed: "Este enlace no es válido." as string, req: null };
  if (req.status === "closed") return { closed: "Esta solicitud ya se cerró. Si necesitas enviar algo más, pide un enlace nuevo a quien te lo envió.", req: null };
  if (isExpired(req)) return { closed: "Este enlace venció. Pide uno nuevo a quien te lo envió.", req: null };
  if (!req.viewedAt) await d.update(schema.fileRequests).set({ viewedAt: new Date() }).where(and(eq(schema.fileRequests.id, req.id)));
  return { closed: null, req };
}
