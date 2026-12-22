import "server-only";
import path from "node:path";
import { Readable, Writable } from "node:stream";
import { Client, FileType } from "basic-ftp";
import { SftpError, type FileEntry } from "./sftp";

/** Conexión FTP (texto plano) o FTPS (TLS explícito). */
export type FtpConn = { host: string; port: number; user: string; password: string; secure: boolean };

const MAX_READ = 1_500_000;
const BINARY = /\.(png|jpe?g|gif|webp|ico|bmp|tiff?|pdf|zip|gz|tgz|bz2|xz|7z|rar|mp[34]|mov|avi|mkv|webm|woff2?|ttf|otf|eot|exe|dll|so|dylib|bin|class|jar|sqlite3?|db)$/i;

async function withFtp<T>(c: FtpConn, fn: (ftp: Client) => Promise<T>): Promise<T> {
  const ftp = new Client(20_000);
  try {
    await ftp.access({ host: c.host, port: c.port, user: c.user, password: c.password, secure: c.secure }).catch((e: Error) => {
      throw new SftpError(`FTP: ${e.message}`);
    });
    return await fn(ftp);
  } catch (e) {
    if (e instanceof SftpError) throw e;
    throw new SftpError(e instanceof Error ? e.message : "Error de FTP");
  } finally {
    ftp.close();
  }
}

/** En FTP no hay realpath: se confina la ruta de forma textual (sin ../). */
function inside(root: string, rel: string) {
  const abs = path.posix.normalize(path.posix.join(root, rel || "."));
  const r = path.posix.normalize(root).replace(/\/+$/, "") || "/";
  if (abs !== r && !abs.startsWith(r === "/" ? "/" : `${r}/`)) throw new SftpError("Ruta fuera de la carpeta del proyecto.");
  return abs;
}

async function download(ftp: Client, abs: string): Promise<Buffer> {
  const chunks: Buffer[] = [];
  const sink = new Writable({
    write(chunk, _enc, cb) {
      chunks.push(Buffer.from(chunk));
      cb();
    },
  });
  await ftp.downloadTo(sink, abs);
  return Buffer.concat(chunks);
}

const mtimeOf = (ftp: Client, abs: string) => ftp.lastMod(abs).then((d) => d.getTime()).catch(() => 0);

export async function listDir(c: FtpConn, root: string, rel: string): Promise<FileEntry[]> {
  return withFtp(c, async (ftp) => {
    const abs = inside(root, rel);
    const items = await ftp.list(abs);
    return items
      .filter((i) => i.name !== "." && i.name !== "..")
      .map((i) => ({
        name: i.name,
        path: path.posix.join(rel || "", i.name),
        type: (i.type === FileType.Directory ? "dir" : i.type === FileType.SymbolicLink ? "link" : "file") as FileEntry["type"],
        size: i.size,
        mtime: i.modifiedAt?.getTime() ?? 0,
        mode: 0,
      }))
      .sort((a, b) => (a.type === "dir" ? 0 : 1) - (b.type === "dir" ? 0 : 1) || a.name.localeCompare(b.name));
  });
}

export async function readFile(c: FtpConn, root: string, rel: string) {
  return withFtp(c, async (ftp) => {
    const abs = inside(root, rel);
    const size = await ftp.size(abs).catch(() => {
      throw new SftpError("No se encontró el archivo (o es una carpeta).");
    });
    const mtime = await mtimeOf(ftp, abs);
    if (BINARY.test(abs) || size > MAX_READ) return { content: null, size, mtime, binary: true };
    const buf = await download(ftp, abs);
    const binary = buf.subarray(0, 8000).includes(0);
    return { content: binary ? null : buf.toString("utf8"), size, mtime, binary };
  });
}

/** Igual que en SFTP: no pisa cambios ajenos y deja copia en .matrix-backups/. */
export async function writeFile(c: FtpConn, root: string, rel: string, content: string, expectedMtime?: number) {
  if (Buffer.byteLength(content) > MAX_READ) throw new SftpError("El archivo es demasiado grande para editarlo aquí.");
  return withFtp(c, async (ftp) => {
    const abs = inside(root, rel);
    const exists = await ftp.size(abs).then(() => true).catch(() => false);
    if (exists) {
      const now = await mtimeOf(ftp, abs);
      if (now && expectedMtime && Math.abs(now - expectedMtime) > 1000) throw new SftpError("El archivo cambió en el servidor mientras lo editabas. Recárgalo antes de guardar.");
      const old = await download(ftp, abs);
      const backups = inside(root, ".matrix-backups");
      await ftp.send(`MKD ${backups}`).catch(() => null);
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      await ftp.uploadFrom(Readable.from(old), path.posix.join(backups, `${rel.replace(/\//g, "__")}.${stamp}`));
    }
    await ftp.uploadFrom(Readable.from(Buffer.from(content, "utf8")), abs);
    return { mtime: await mtimeOf(ftp, abs), size: Buffer.byteLength(content), created: !exists };
  });
}

export async function makeDir(c: FtpConn, root: string, rel: string) {
  return withFtp(c, async (ftp) => {
    await ftp.send(`MKD ${inside(root, rel)}`);
  });
}

export async function removePath(c: FtpConn, root: string, rel: string) {
  if (!rel || rel === "." || rel === "/") throw new SftpError("No se puede borrar la raíz del proyecto.");
  return withFtp(c, async (ftp) => {
    const abs = inside(root, rel);
    const isFile = await ftp.size(abs).then(() => true).catch(() => false);
    if (isFile) await ftp.remove(abs);
    else
      await ftp.send(`RMD ${abs}`).catch(() => {
        throw new SftpError("Solo se pueden borrar carpetas vacías desde aquí.");
      });
  });
}

export async function renamePath(c: FtpConn, root: string, from: string, to: string) {
  return withFtp(c, async (ftp) => {
    await ftp.rename(inside(root, from), inside(root, to));
  });
}

export async function checkRoot(c: FtpConn, root: string) {
  return withFtp(c, async (ftp) => {
    await ftp.cd(root).catch(() => {
      throw new SftpError("Esa carpeta no existe en el FTP.");
    });
    return ftp.pwd();
  });
}

export async function readRaw(c: FtpConn, root: string, rel: string, max = 15_000_000) {
  return withFtp(c, async (ftp) => {
    const abs = inside(root, rel);
    const size = await ftp.size(abs);
    if (size > max) throw new SftpError("Archivo demasiado grande para descargarlo aquí.");
    return download(ftp, abs);
  });
}
