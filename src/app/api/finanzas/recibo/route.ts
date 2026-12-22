import { NextResponse } from "next/server";
import { db, schema } from "@/db";
import { getSession } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { newId } from "@/lib/crypto";
import { cleanName, storeFile } from "@/lib/files/storage";

const OK = /^(image\/(jpeg|png|webp|gif|heic|heif)|application\/pdf)$/;

/** Sube una factura o recibo (foto o PDF) para leerlo con IA. Queda en Archivos › recibos. */
export async function POST(req: Request) {
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt || !can(s.user.role, "billing.manage")) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const form = await req.formData().catch(() => null);
  const f = form?.get("file");
  if (!(f instanceof File) || !f.size) return NextResponse.json({ error: "Elige una foto o un PDF" }, { status: 400 });
  if (!OK.test(f.type)) return NextResponse.json({ error: "Solo fotos (JPG, PNG, WEBP, HEIC) o PDF" }, { status: 415 });
  if (f.size > 15 * 1024 * 1024) return NextResponse.json({ error: "El archivo supera 15 MB" }, { status: 413 });
  const id = newId();
  const storageKey = `recibos/${id}`;
  const sha256 = await storeFile(storageKey, Buffer.from(await f.arrayBuffer()));
  await db()
    .insert(schema.files)
    .values({ id, projectId: null, folder: "recibos", name: cleanName(f.name || "recibo"), mimeType: f.type, size: f.size, storageKey, sha256, uploadedBy: s.user.id });
  return NextResponse.json({ ok: true, id, name: f.name, mimeType: f.type });
}
