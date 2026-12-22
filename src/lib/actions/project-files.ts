"use server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { SftpError, listDir, makeDir, readFile, removePath, renamePath, writeFile, type FileEntry } from "@/lib/infra/sftp";

type R<T> = { ok: true; data: T } | { ok: false; error: string };

async function project(projectId: string) {
  const [p] = await db().select().from(schema.projects).where(eq(schema.projects.id, z.string().parse(projectId))).limit(1);
  if (!p) throw new SftpError("El proyecto no existe.");
  if (!p.serverId || !p.serverPath) throw new SftpError("Este proyecto no tiene carpeta en un servidor. Configúrala en Ajustes del proyecto.");
  return p as typeof p & { serverId: string; serverPath: string };
}
const rel = z.string().max(1000).transform((v) => v.replace(/^\/+/, ""));
const fail = (e: unknown): { ok: false; error: string } => ({ ok: false, error: e instanceof SftpError || e instanceof z.ZodError ? e.message : e instanceof Error ? `Error: ${e.message}` : "Error" });

export async function fsList(projectId: string, dir: string): Promise<R<FileEntry[]>> {
  try {
    await authorize("infra.manage");
    const p = await project(projectId);
    return { ok: true, data: await listDir(p.serverId, p.serverPath, rel.parse(dir)) };
  } catch (e) {
    return fail(e);
  }
}

export async function fsRead(projectId: string, file: string): Promise<R<{ content: string | null; size: number; mtime: number; binary: boolean }>> {
  try {
    await authorize("infra.manage");
    const p = await project(projectId);
    return { ok: true, data: await readFile(p.serverId, p.serverPath, rel.parse(file)) };
  } catch (e) {
    return fail(e);
  }
}

export async function fsWrite(projectId: string, file: string, content: string, expectedMtime?: number): Promise<R<{ mtime: number; size: number }>> {
  try {
    const { user } = await authorize("infra.manage");
    const p = await project(projectId);
    const f = rel.parse(file);
    if (!f) throw new SftpError("Falta el nombre del archivo.");
    const r = await writeFile(p.serverId, p.serverPath, f, z.string().parse(content), expectedMtime);
    await recordActivity({ actorId: user.id, verb: "project.file_saved", entityType: "project", entityId: p.id, projectId: p.id, summary: `${r.created ? "Creó" : "Editó"} ${f} en el servidor` });
    return { ok: true, data: r };
  } catch (e) {
    return fail(e);
  }
}

export async function fsMkdir(projectId: string, dir: string): Promise<R<null>> {
  try {
    const { user } = await authorize("infra.manage");
    const p = await project(projectId);
    const d = rel.parse(dir);
    await makeDir(p.serverId, p.serverPath, d);
    await recordActivity({ actorId: user.id, verb: "project.file_saved", entityType: "project", entityId: p.id, projectId: p.id, summary: `Creó la carpeta ${d} en el servidor` });
    return { ok: true, data: null };
  } catch (e) {
    return fail(e);
  }
}

export async function fsRename(projectId: string, from: string, to: string): Promise<R<null>> {
  try {
    const { user } = await authorize("infra.manage");
    const p = await project(projectId);
    await renamePath(p.serverId, p.serverPath, rel.parse(from), rel.parse(to));
    await recordActivity({ actorId: user.id, verb: "project.file_saved", entityType: "project", entityId: p.id, projectId: p.id, summary: `Renombró ${from} → ${to} en el servidor` });
    return { ok: true, data: null };
  } catch (e) {
    return fail(e);
  }
}

export async function fsDelete(projectId: string, path: string): Promise<R<null>> {
  try {
    const { user } = await authorize("infra.manage");
    const p = await project(projectId);
    await removePath(p.serverId, p.serverPath, rel.parse(path));
    await recordActivity({ actorId: user.id, verb: "project.file_deleted", entityType: "project", entityId: p.id, projectId: p.id, summary: `Borró ${path} del servidor` });
    return { ok: true, data: null };
  } catch (e) {
    return fail(e);
  }
}
