"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { removeProjectFtp, saveProjectFtp } from "@/lib/actions/project-files";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Current = { protocol: "ftp" | "ftps" | "sftp" | null; host: string | null; port: number | null; user: string | null; path: string | null; hasSecret: boolean };

/** Acceso directo por FTP/FTPS/SFTP para webs que no están en un servidor de Infra. */
export function FtpForm({ projectId, current, onServer }: { projectId: string; current: Current; onServer: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [protocol, setProtocol] = useState(current.protocol ?? "ftps");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const field = "grid gap-1 text-xs text-muted-foreground";
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const r = await saveProjectFtp(projectId, fd);
          setMsg(r.ok ? { ok: true, text: `Conectado. Carpeta: ${r.root}` } : { ok: false, text: r.error });
          if (r.ok) router.refresh();
        });
      }}
    >
      {onServer && <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">Este proyecto ya usa una carpeta en un servidor de Infra; esa tiene prioridad. Quítala arriba si prefieres el FTP.</p>}
      <div className="grid gap-3 sm:grid-cols-[8rem_1fr_6rem]">
        <label className={field}>
          Protocolo
          <select name="protocol" value={protocol} onChange={(e) => setProtocol(e.target.value as typeof protocol)} className="h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground">
            <option value="ftps">FTPS (FTP con TLS)</option>
            <option value="sftp">SFTP (SSH)</option>
            <option value="ftp">FTP sin cifrar</option>
          </select>
        </label>
        <label className={field}>
          Servidor
          <Input name="host" defaultValue={current.host ?? ""} placeholder="ftp.midominio.com" required autoComplete="off" />
        </label>
        <label className={field}>
          Puerto
          <Input name="port" type="number" defaultValue={current.port ?? ""} placeholder={protocol === "sftp" ? "22" : "21"} />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={field}>
          Usuario
          <Input name="user" defaultValue={current.user ?? ""} required autoComplete="off" />
        </label>
        <label className={field}>
          Contraseña {current.hasSecret && <span>(guardada; déjala vacía para no cambiarla)</span>}
          <Input name="password" type="password" autoComplete="new-password" required={!current.hasSecret} />
        </label>
      </div>
      <label className={field}>
        Carpeta de la web
        <Input name="path" defaultValue={current.path ?? "/public_html"} placeholder="/public_html" required />
      </label>
      {protocol === "ftp" && <p className="text-xs text-warning">FTP sin cifrar envía la contraseña en claro por internet. Usa FTPS o SFTP si el hosting lo permite.</p>}
      {msg && <p className={`text-xs ${msg.ok ? "text-success" : "text-destructive"}`} role="status">{msg.text}</p>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending}>{pending ? "Probando conexión…" : "Guardar y probar"}</Button>
        {current.host && (
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={() =>
              start(async () => {
                await removeProjectFtp(projectId);
                setMsg({ ok: true, text: "Acceso FTP quitado." });
                router.refresh();
              })
            }
          >
            Quitar acceso
          </Button>
        )}
      </div>
    </form>
  );
}
