import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { open as unseal } from "@/lib/vault";
import * as ftp from "./ftp";
import * as sftp from "./sftp";
import { SftpError, type SshSource } from "./sftp";

type Project = typeof schema.projects.$inferSelect;

/** Dónde están los archivos de un proyecto: un servidor de Infra o un acceso FTP/FTPS/SFTP propio. */
export type RemoteTarget =
  | { kind: "ssh"; src: SshSource; root: string; label: string }
  | { kind: "ftp"; conn: ftp.FtpConn; root: string; label: string };

export function hasRemote(p: Project) {
  return !!(p.serverId && p.serverPath) || !!(p.ftpProtocol && p.ftpHost && p.ftpUser && p.ftpSecret && p.ftpPath);
}

export function targetFor(p: Project): RemoteTarget {
  if (p.serverId && p.serverPath) return { kind: "ssh", src: p.serverId, root: p.serverPath, label: "servidor" };
  if (p.ftpProtocol && p.ftpHost && p.ftpUser && p.ftpSecret && p.ftpPath) {
    const password = unseal(p.ftpSecret);
    if (p.ftpProtocol === "sftp")
      return {
        kind: "ssh",
        root: p.ftpPath,
        label: "SFTP",
        src: {
          host: p.ftpHost,
          port: p.ftpPort ?? 22,
          username: p.ftpUser,
          password,
          fingerprint: p.ftpFingerprint,
          pin: (fp) => void db().update(schema.projects).set({ ftpFingerprint: fp }).where(eq(schema.projects.id, p.id)),
        },
      };
    return { kind: "ftp", root: p.ftpPath, label: p.ftpProtocol.toUpperCase(), conn: { host: p.ftpHost, port: p.ftpPort ?? 21, user: p.ftpUser, password, secure: p.ftpProtocol === "ftps" } };
  }
  throw new SftpError("Este proyecto no tiene carpeta en un servidor ni acceso FTP. Configúralo en Ajustes del proyecto.");
}

export const remoteFs = {
  list: (t: RemoteTarget, rel: string) => (t.kind === "ssh" ? sftp.listDir(t.src, t.root, rel) : ftp.listDir(t.conn, t.root, rel)),
  read: (t: RemoteTarget, rel: string) => (t.kind === "ssh" ? sftp.readFile(t.src, t.root, rel) : ftp.readFile(t.conn, t.root, rel)),
  write: (t: RemoteTarget, rel: string, content: string, expectedMtime?: number) =>
    t.kind === "ssh" ? sftp.writeFile(t.src, t.root, rel, content, expectedMtime) : ftp.writeFile(t.conn, t.root, rel, content, expectedMtime),
  mkdir: (t: RemoteTarget, rel: string) => (t.kind === "ssh" ? sftp.makeDir(t.src, t.root, rel) : ftp.makeDir(t.conn, t.root, rel)),
  remove: (t: RemoteTarget, rel: string) => (t.kind === "ssh" ? sftp.removePath(t.src, t.root, rel) : ftp.removePath(t.conn, t.root, rel)),
  rename: (t: RemoteTarget, from: string, to: string) => (t.kind === "ssh" ? sftp.renamePath(t.src, t.root, from, to) : ftp.renamePath(t.conn, t.root, from, to)),
  raw: (t: RemoteTarget, rel: string) => (t.kind === "ssh" ? sftp.readRaw(t.src, t.root, rel) : ftp.readRaw(t.conn, t.root, rel)),
  check: (t: RemoteTarget) => (t.kind === "ssh" ? sftp.checkRoot(t.src, t.root) : ftp.checkRoot(t.conn, t.root)),
};
