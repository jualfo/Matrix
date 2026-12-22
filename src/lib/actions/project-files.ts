"use server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { seal } from "@/lib/vault";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { SftpError, type FileEntry } from "@/lib/infra/sftp";
import { remoteFs, targetFor } from "@/lib/infra/remote-fs";

type R<T> = { ok: true; data: T } | { ok: false; error: string };

async function project(projectId: string) {
  const [p] = await db().select().from(schema.projects).where(eq(schema.projects.id, z.string().parse(projectId))).limit(1);
  if (!p) throw new SftpError("El proyecto no existe.");
  return { ...p, t: targetFor(p) };
}
const rel = z.string().max(1000).transform((v) => v.replace(/^\/+/, ""));
const fail = (e: unknown): { ok: false; error: string } => ({ ok: false, error: e instanceof SftpError || e instanceof z.ZodError ? e.message : e instanceof Error ? `Error: ${e.message}` : "Error" });

export async function fsList(projectId: string, dir: string): Promise<R<FileEntry[]>> {
  try {
    await authorize("infra.manage");
    const p = await project(projectId);
    return { ok: true, data: await remoteFs.list(p.t, rel.parse(dir)) };
  } catch (e) {
    return fail(e);
  }
}

export async function fsRead(projectId: string, file: string): Promise<R<{ content: string | null; size: number; mtime: number; binary: boolean }>> {
  try {
    await authorize("infra.manage");
    const p = await project(projectId);
    return { ok: true, data: await remoteFs.read(p.t, rel.parse(file)) };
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
    const r = await remoteFs.write(p.t, f, z.string().parse(content), expectedMtime);
    await recordActivity({ actorId: user.id, verb: "project.file_saved", entityType: "project", entityId: p.id, projectId: p.id, summary: `${r.created ? "Creó" : "Editó"} ${f} (${p.t.label})` });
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
    await remoteFs.mkdir(p.t, d);
    await recordActivity({ actorId: user.id, verb: "project.file_saved", entityType: "project", entityId: p.id, projectId: p.id, summary: `Creó la carpeta ${d} (${p.t.label})` });
    return { ok: true, data: null };
  } catch (e) {
    return fail(e);
  }
}

export async function fsRename(projectId: string, from: string, to: string): Promise<R<null>> {
  try {
    const { user } = await authorize("infra.manage");
    const p = await project(projectId);
    await remoteFs.rename(p.t, rel.parse(from), rel.parse(to));
    await recordActivity({ actorId: user.id, verb: "project.file_saved", entityType: "project", entityId: p.id, projectId: p.id, summary: `Renombró ${from} → ${to} (${p.t.label})` });
    return { ok: true, data: null };
  } catch (e) {
    return fail(e);
  }
}

export async function fsDelete(projectId: string, path: string): Promise<R<null>> {
  try {
    const { user } = await authorize("infra.manage");
    const p = await project(projectId);
    await remoteFs.remove(p.t, rel.parse(path));
    await recordActivity({ actorId: user.id, verb: "project.file_deleted", entityType: "project", entityId: p.id, projectId: p.id, summary: `Borró ${path} (${p.t.label})` });
    return { ok: true, data: null };
  } catch (e) {
    return fail(e);
  }
}

// ─── Acceso FTP / FTPS / SFTP (webs que no están en un servidor de Infra) ─────────

const ftpInput = z.object({
  protocol: z.enum(["ftp", "ftps", "sftp"]),
  host: z.string().trim().min(3, "Falta el servidor").max(255).regex(/^[a-zA-Z0-9.-]+$/, "Solo el nombre del servidor, sin ftp:// ni rutas"),
  port: z.coerce.number().int().min(1).max(65535).optional(),
  user: z.string().trim().min(1, "Falta el usuario").max(120),
  password: z.string().max(500).optional(),
  path: z.string().trim().min(1).max(500).transform((v) => v.replace(/\/+$/, "") || "/").refine((v) => v.startsWith("/"), "La carpeta debe empezar por /"),
});

/** Guarda el acceso y prueba la conexión antes de dejarlo activo. La contraseña se guarda cifrada. */
export async function saveProjectFtp(projectId: string, form: FormData): Promise<{ ok: true; root: string } | { ok: false; error: string }> {
  try {
    const { user } = await authorize("infra.manage");
    const [p] = await db().select().from(schema.projects).where(eq(schema.projects.id, z.string().parse(projectId))).limit(1);
    if (!p) throw new SftpError("El proyecto no existe.");
    const i = ftpInput.parse(Object.fromEntries(form));
    const secret = i.password ? seal(i.password) : p.ftpSecret;
    if (!secret) throw new SftpError("Escribe la contraseña del FTP.");
    const changedHost = p.ftpHost !== i.host || p.ftpProtocol !== i.protocol;
    const next = { ...p, ftpProtocol: i.protocol, ftpHost: i.host, ftpPort: i.port ?? (i.protocol === "sftp" ? 22 : 21), ftpUser: i.user, ftpSecret: secret, ftpPath: i.path, ftpFingerprint: changedHost ? null : p.ftpFingerprint, serverId: null, serverPath: null };
    const root = await remoteFs.check(targetFor(next));
    await db()
      .update(schema.projects)
      .set({ ftpProtocol: next.ftpProtocol, ftpHost: next.ftpHost, ftpPort: next.ftpPort, ftpUser: next.ftpUser, ftpSecret: secret, ftpPath: next.ftpPath, ...(changedHost ? { ftpFingerprint: null } : {}) })
      .where(eq(schema.projects.id, p.id));
    await recordActivity({ actorId: user.id, verb: "project.ftp_saved", entityType: "project", entityId: p.id, projectId: p.id, summary: `Configuró el acceso ${i.protocol.toUpperCase()} ${i.user}@${i.host}` });
    revalidatePath(`/proyectos/${p.slug}`, "layout");
    return { ok: true, root: String(root) };
  } catch (e) {
    return fail(e);
  }
}

export async function removeProjectFtp(projectId: string): Promise<{ ok: boolean }> {
  const { user } = await authorize("infra.manage");
  const [p] = await db().select().from(schema.projects).where(eq(schema.projects.id, z.string().parse(projectId))).limit(1);
  if (!p) return { ok: false };
  await db().update(schema.projects).set({ ftpProtocol: null, ftpHost: null, ftpPort: null, ftpUser: null, ftpSecret: null, ftpPath: null, ftpFingerprint: null }).where(eq(schema.projects.id, p.id));
  await recordActivity({ actorId: user.id, verb: "project.ftp_removed", entityType: "project", entityId: p.id, projectId: p.id, summary: "Quitó el acceso FTP del proyecto" });
  revalidatePath(`/proyectos/${p.slug}`, "layout");
  return { ok: true };
}
