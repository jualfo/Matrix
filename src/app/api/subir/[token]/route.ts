import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { newId } from "@/lib/crypto";
import { env } from "@/lib/env";
import { cleanName, removeStored, storeFile } from "@/lib/files/storage";
import { ALLOWED_HINT, REQUEST_MAX_FILES, allowedUpload, openRequestLink } from "@/lib/files/requests";

type Ctx = { params: Promise<{ token: string }> };
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** El cliente sube un documento desde el enlace público de la solicitud. */
export async function POST(req: Request, { params }: Ctx) {
  const { closed, req: r } = await openRequestLink((await params).token);
  if (closed || !r) return bad(closed ?? "Enlace no válido", 410);
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || !file.size) return bad("El archivo está vacío.");
  const max = env().MATRIX_MAX_UPLOAD_MB;
  if (file.size > max * 1024 * 1024) return bad(`«${file.name}» supera ${max} MB.`, 413);
  if (!allowedUpload(file.name)) return bad(`Ese tipo de archivo no se acepta. Sube ${ALLOWED_HINT}.`, 415);
  const item = String(form?.get("item") ?? "").slice(0, 200);
  if (item && !r.items.includes(item)) return bad("Documento no válido.");
  const d = db();
  const [{ n }] = await d.select({ n: sql<number>`count(*)` }).from(schema.files).where(eq(schema.files.requestId, r.id));
  if (Number(n) >= REQUEST_MAX_FILES) return bad(`Ya se subieron ${REQUEST_MAX_FILES} archivos, el máximo para esta solicitud.`, 429);
  const id = newId();
  const storageKey = `${r.projectId}/${id}`;
  const sha256 = await storeFile(storageKey, Buffer.from(await file.arrayBuffer()));
  const name = cleanName(file.name);
  await d.insert(schema.files).values({
    id,
    projectId: r.projectId,
    folder: item ? `${r.folder}/${item.replace(/[/\\]/g, "-").replace(/[^\p{L}\p{N} ._-]/gu, "").slice(0, 60)}` : r.folder,
    name,
    mimeType: (file.type || "application/octet-stream").slice(0, 120),
    size: file.size,
    storageKey,
    sha256,
    uploadedBy: r.createdBy,
    requestId: r.id,
    requestItem: item || null,
  });
  await d.update(schema.fileRequests).set({ lastUploadAt: new Date() }).where(eq(schema.fileRequests.id, r.id));
  return NextResponse.json({ ok: true, file: { id, name, size: file.size, item } });
}

/** Quita un archivo que el cliente subió por error (solo de esta solicitud y mientras siga abierta). */
export async function DELETE(req: Request, { params }: Ctx) {
  const { closed, req: r } = await openRequestLink((await params).token);
  if (closed || !r) return bad(closed ?? "Enlace no válido", 410);
  const fileId = new URL(req.url).searchParams.get("file") ?? "";
  const [f] = await db().select().from(schema.files).where(and(eq(schema.files.id, fileId), eq(schema.files.requestId, r.id))).limit(1);
  if (!f) return bad("Archivo no encontrado", 404);
  await removeStored(f.storageKey);
  await db().delete(schema.files).where(eq(schema.files.id, f.id));
  return NextResponse.json({ ok: true });
}
