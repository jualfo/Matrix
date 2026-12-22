import "server-only";
import path from "node:path";
import { Client, type SFTPWrapper } from "ssh2";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { open as unseal } from "@/lib/vault";

export class SftpError extends Error {}

export type FileEntry = { name: string; path: string; type: "dir" | "file" | "link"; size: number; mtime: number; mode: number };

const MAX_READ = 1_500_000;
const BINARY = /\.(png|jpe?g|gif|webp|ico|bmp|tiff?|pdf|zip|gz|tgz|bz2|xz|7z|rar|mp[34]|mov|avi|mkv|webm|woff2?|ttf|otf|eot|exe|dll|so|dylib|bin|class|jar|sqlite3?|db)$/i;

async function serverCreds(serverId: string) {
  const [server] = await db().select().from(schema.servers).where(eq(schema.servers.id, serverId)).limit(1);
  if (!server) throw new SftpError("El servidor ya no existe en Infra.");
  if (!server.vaultItemId) throw new SftpError("El servidor no tiene credenciales guardadas en el Vault.");
  const [item] = await db().select({ secret: schema.vaultItems.secret }).from(schema.vaultItems).where(eq(schema.vaultItems.id, server.vaultItemId)).limit(1);
  if (!item) throw new SftpError("No se encontró la credencial del servidor.");
  return { server, secret: unseal(item.secret) };
}

/** Conexión SSH directa (p. ej. el SFTP de un hosting que no está en Infra). */
export type SshDirect = { host: string; port: number; username: string; password: string; fingerprint: string | null; pin: (fp: string) => void };
/** Un servidor de Infra (por id) o una conexión directa. */
export type SshSource = string | SshDirect;

async function resolve(src: SshSource) {
  if (typeof src !== "string") return { host: src.host, port: src.port, username: src.username, auth: { password: src.password }, fingerprint: src.fingerprint, pin: src.pin };
  const { server, secret } = await serverCreds(src);
  return {
    host: server.host,
    port: server.port,
    username: server.username,
    auth: server.authMethod === "key" ? { privateKey: secret } : { password: secret },
    fingerprint: server.hostFingerprint,
    pin: (fp: string) => void db().update(schema.servers).set({ hostFingerprint: fp }).where(eq(schema.servers.id, server.id)),
  };
}

/** Abre SFTP con las mismas reglas que la terminal (huella del host fijada en la primera conexión). */
async function withSftp<T>(src: SshSource, fn: (sftp: SFTPWrapper) => Promise<T>): Promise<T> {
  const server = await resolve(src);
  const ssh = new Client();
  try {
    const sftp = await new Promise<SFTPWrapper>((resolve, reject) => {
      ssh
        .on("ready", () => ssh.sftp((err, s) => (err ? reject(err) : resolve(s))))
        .on("error", (err) => reject(new SftpError(`SSH: ${err.message}`)))
        .connect({
          host: server.host,
          port: server.port,
          username: server.username,
          ...server.auth,
          readyTimeout: 15_000,
          hostHash: "sha256",
          hostVerifier: (fp: string) => {
            if (!server.fingerprint) {
              server.pin(fp);
              return true;
            }
            return server.fingerprint === fp;
          },
        });
    });
    return await fn(sftp);
  } finally {
    ssh.end();
  }
}

/** La ruta pedida tiene que quedar dentro de la raíz del proyecto (sin escapar con ../ ni enlaces). */
function inside(root: string, rel: string) {
  const abs = path.posix.normalize(path.posix.join(root, rel || "."));
  const r = path.posix.normalize(root).replace(/\/+$/, "") || "/";
  if (abs !== r && !abs.startsWith(r === "/" ? "/" : `${r}/`)) throw new SftpError("Ruta fuera de la carpeta del proyecto.");
  return abs;
}

const p = <T>(f: (cb: (err: Error | null | undefined, v: T) => void) => void) =>
  new Promise<T>((resolve, reject) => f((err, v) => (err ? reject(new SftpError(err.message)) : resolve(v))));

async function realInside(sftp: SFTPWrapper, root: string, abs: string) {
  const [realRoot, real] = await Promise.all([p<string>((cb) => sftp.realpath(root, cb)), p<string>((cb) => sftp.realpath(abs, cb)).catch(() => abs)]);
  inside(realRoot, path.posix.relative(realRoot, real));
  return real;
}

export async function listDir(src: SshSource, root: string, rel: string): Promise<FileEntry[]> {
  return withSftp(src, async (sftp) => {
    const abs = await realInside(sftp, root, inside(root, rel));
    const items = await p<{ filename: string; attrs: { size: number; mtime: number; mode: number; isDirectory(): boolean; isSymbolicLink(): boolean } }[]>((cb) => sftp.readdir(abs, cb as never));
    return items
      .filter((i) => i.filename !== "." && i.filename !== "..")
      .map((i) => ({
        name: i.filename,
        path: path.posix.join(rel || "", i.filename),
        type: (i.attrs.isDirectory() ? "dir" : i.attrs.isSymbolicLink() ? "link" : "file") as FileEntry["type"],
        size: i.attrs.size,
        mtime: i.attrs.mtime * 1000,
        mode: i.attrs.mode,
      }))
      .sort((a, b) => (a.type === "dir" ? 0 : 1) - (b.type === "dir" ? 0 : 1) || a.name.localeCompare(b.name));
  });
}

export async function readFile(src: SshSource, root: string, rel: string): Promise<{ content: string | null; size: number; mtime: number; binary: boolean }> {
  return withSftp(src, async (sftp) => {
    const abs = await realInside(sftp, root, inside(root, rel));
    const st = await p<{ size: number; mtime: number; isDirectory(): boolean }>((cb) => sftp.stat(abs, cb as never));
    if (st.isDirectory()) throw new SftpError("Es una carpeta.");
    if (BINARY.test(abs) || st.size > MAX_READ) return { content: null, size: st.size, mtime: st.mtime * 1000, binary: true };
    const buf = await p<Buffer>((cb) => sftp.readFile(abs, cb as never));
    const binary = buf.subarray(0, 8000).includes(0);
    return { content: binary ? null : buf.toString("utf8"), size: st.size, mtime: st.mtime * 1000, binary };
  });
}

/**
 * Guarda un archivo. Si `expectedMtime` no coincide con el del servidor, alguien lo cambió mientras
 * lo editabas y no se sobrescribe. Antes de escribir deja una copia en .matrix-backups/ del proyecto.
 */
export async function writeFile(src: SshSource, root: string, rel: string, content: string, expectedMtime?: number) {
  if (Buffer.byteLength(content) > MAX_READ) throw new SftpError("El archivo es demasiado grande para editarlo aquí.");
  return withSftp(src, async (sftp) => {
    const abs = inside(root, rel);
    await realInside(sftp, root, path.posix.dirname(abs));
    const st = await p<{ mtime: number; mode: number }>((cb) => sftp.stat(abs, cb as never)).catch(() => null);
    if (st && expectedMtime && Math.abs(st.mtime * 1000 - expectedMtime) > 1000) throw new SftpError("El archivo cambió en el servidor mientras lo editabas. Recárgalo antes de guardar.");
    if (st) {
      const backups = inside(root, ".matrix-backups");
      await p<void>((cb) => sftp.mkdir(backups, cb as never)).catch(() => null);
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const old = await p<Buffer>((cb) => sftp.readFile(abs, cb as never));
      await p<void>((cb) => sftp.writeFile(path.posix.join(backups, `${rel.replace(/\//g, "__")}.${stamp}`), old, cb as never));
    }
    await p<void>((cb) => sftp.writeFile(abs, Buffer.from(content, "utf8"), st ? { mode: st.mode } : {}, cb as never));
    const after = await p<{ mtime: number; size: number }>((cb) => sftp.stat(abs, cb as never));
    return { mtime: after.mtime * 1000, size: after.size, created: !st };
  });
}

export async function makeDir(src: SshSource, root: string, rel: string) {
  return withSftp(src, async (sftp) => {
    const abs = inside(root, rel);
    await realInside(sftp, root, path.posix.dirname(abs));
    await p<void>((cb) => sftp.mkdir(abs, cb as never));
  });
}

export async function removePath(src: SshSource, root: string, rel: string) {
  if (!rel || rel === "." || rel === "/") throw new SftpError("No se puede borrar la raíz del proyecto.");
  return withSftp(src, async (sftp) => {
    const abs = await realInside(sftp, root, inside(root, rel));
    const st = await p<{ isDirectory(): boolean }>((cb) => sftp.stat(abs, cb as never));
    if (st.isDirectory()) await p<void>((cb) => sftp.rmdir(abs, cb as never)).catch(() => {
      throw new SftpError("Solo se pueden borrar carpetas vacías desde aquí.");
    });
    else await p<void>((cb) => sftp.unlink(abs, cb as never));
  });
}

export async function renamePath(src: SshSource, root: string, from: string, to: string) {
  return withSftp(src, async (sftp) => {
    const a = await realInside(sftp, root, inside(root, from));
    const b = inside(root, to);
    await realInside(sftp, root, path.posix.dirname(b));
    await p<void>((cb) => sftp.rename(a, b, cb as never));
  });
}

/** Comprueba que la carpeta existe (al configurar el proyecto). */
export async function checkRoot(src: SshSource, root: string) {
  return withSftp(src, async (sftp) => {
    const st = await p<{ isDirectory(): boolean }>((cb) => sftp.stat(root, cb as never));
    if (!st.isDirectory()) throw new SftpError("Esa ruta no es una carpeta.");
    return p<string>((cb) => sftp.realpath(root, cb));
  });
}

/** Descarga cruda (imágenes, PDFs) con límite de tamaño. */
export async function readRaw(src: SshSource, root: string, rel: string, max = 15_000_000) {
  return withSftp(src, async (sftp) => {
    const abs = await realInside(sftp, root, inside(root, rel));
    const st = await p<{ size: number }>((cb) => sftp.stat(abs, cb as never));
    if (st.size > max) throw new SftpError("Archivo demasiado grande para descargarlo aquí.");
    return p<Buffer>((cb) => sftp.readFile(abs, cb as never));
  });
}
