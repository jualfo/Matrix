import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { recordActivity } from "@/lib/activity";
import { newId } from "@/lib/crypto";
import { env } from "@/lib/env";
import { cleanFolder, cleanName, storeFile } from "@/lib/files/storage";

/** Subida multipart: projectId, folder, file (uno o varios). */
export async function POST(req: Request) {
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt || !can(s.user.role, "projects.edit")) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Formulario no válido" }, { status: 400 });
  const projectId = String(form.get("projectId") ?? "");
  const [p] = await db().select({ id: schema.projects.id, name: schema.projects.name }).from(schema.projects).where(eq(schema.projects.id, projectId)).limit(1);
  if (!p) return NextResponse.json({ error: "Proyecto no encontrado" }, { status: 404 });
  const folder = cleanFolder(String(form.get("folder") ?? ""));
  const max = env().MATRIX_MAX_UPLOAD_MB * 1024 * 1024;
  const files = form.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return NextResponse.json({ error: "Elige al menos un archivo" }, { status: 400 });
  const saved: string[] = [];
  for (const f of files) {
    if (f.size > max) return NextResponse.json({ error: `«${f.name}» supera ${env().MATRIX_MAX_UPLOAD_MB} MB` }, { status: 413 });
    const id = newId();
    const storageKey = `${p.id}/${id}`;
    const sha256 = await storeFile(storageKey, Buffer.from(await f.arrayBuffer()));
    await db()
      .insert(schema.files)
      .values({ id, projectId: p.id, folder, name: cleanName(f.name), mimeType: (f.type || "application/octet-stream").slice(0, 120), size: f.size, storageKey, sha256, uploadedBy: s.user.id });
    saved.push(f.name);
  }
  await recordActivity({ actorId: s.user.id, verb: "file.uploaded", entityType: "file", projectId: p.id, summary: saved.length === 1 ? `Subió ${saved[0]}` : `Subió ${saved.length} archivos` });
  return NextResponse.json({ ok: true, count: saved.length });
}
