import { DeleteForm } from "@/components/ui/confirm-delete";
import Link from "next/link";
import { and, desc, eq, like, or } from "drizzle-orm";
import { Download, File, FileCode, FileImage, FileText, Folder, FolderPlus, Film, Music, X } from "lucide-react";
import { db, schema } from "@/db";
import { getProjectBySlug } from "@/lib/queries";
import { deleteFile, renameFile } from "@/lib/actions/files";
import { previewKind, readStored } from "@/lib/files/storage";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Uploader } from "@/components/files/uploader";
import { likeText, timeAgo } from "@/lib/utils";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { ServerFiles } from "@/components/projects/server-files";
import { hasRemote } from "@/lib/infra/remote-fs";
import { FileRequests, type RequestRow } from "@/components/files/file-requests";
import { requestLink, requestState } from "@/lib/files/requests";

const size = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n > 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`);
const ICONS = { image: FileImage, pdf: FileText, text: FileCode, video: Film, audio: Music } as const;

export default async function ProjectFiles({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ carpeta?: string; ver?: string; nueva?: string; origen?: string }> }) {
  const p = await getProjectBySlug((await params).slug);
  const sp = await searchParams;
  const { user } = await requireUser();
  const onServer = !!(p.serverId && p.serverPath);
  const hasServer = hasRemote(p) && can(user.role, "infra.manage");
  const origen = sp.origen === "documentos" || !hasServer ? "documentos" : "servidor";
  const tabs = (
    <nav className="flex w-fit gap-1 rounded-lg bg-muted p-1 text-xs" aria-label="Origen de los archivos">
      {[
        ["servidor", onServer ? "Código en el servidor" : `Archivos por ${p.ftpProtocol?.toUpperCase()}`],
        ["documentos", "Documentos subidos"],
      ].map(([k, l]) => (
        <Link key={k} href={`/proyectos/${p.slug}/archivos?origen=${k}`} aria-current={origen === k ? "page" : undefined} className={`rounded-md px-3 py-1.5 ${origen === k ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
          {l}
        </Link>
      ))}
    </nav>
  );
  if (origen === "servidor") {
    const [srv] = onServer ? await db().select({ name: schema.servers.name }).from(schema.servers).where(eq(schema.servers.id, p.serverId!)).limit(1) : [];
    return (
      <div className="grid gap-4">
        {tabs}
        <ServerFiles projectId={p.id} root={onServer ? p.serverPath! : p.ftpPath!} serverName={onServer ? (srv?.name ?? "servidor") : `${p.ftpProtocol?.toUpperCase()} ${p.ftpHost}`} />
      </div>
    );
  }
  const folder = (sp.carpeta ?? "").replace(/^\/+|\/+$/g, "");
  const base = `/proyectos/${p.slug}/archivos`;
  const href = (f: string, extra = "") => `${base}?${hasServer ? "origen=documentos&" : ""}carpeta=${encodeURIComponent(f)}${extra}`;
  const rows = await db()
    .select()
    .from(schema.files)
    .where(and(eq(schema.files.projectId, p.id), folder ? or(eq(schema.files.folder, folder), like(schema.files.folder, `${likeText(folder)}/%`)) : undefined))
    .orderBy(desc(schema.files.createdAt));
  const here = rows.filter((r) => r.folder === folder);
  const subfolders = [...new Set(rows.filter((r) => r.folder !== folder).map((r) => r.folder.slice(folder ? folder.length + 1 : 0).split("/")[0]))].sort();
  if (sp.nueva) subfolders.push(sp.nueva.replace(/[/\\]/g, "").slice(0, 60));
  const viewing = sp.ver ? rows.find((r) => r.id === sp.ver) : null;
  const kind = viewing ? previewKind(viewing.name, viewing.mimeType) : null;
  let text: string | null = null;
  if (viewing && kind === "text") {
    const buf = await readStored(viewing.storageKey).catch(() => null);
    text = buf ? buf.subarray(0, 300_000).toString("utf8") + (buf.length > 300_000 ? "\n… (recortado)" : "") : null;
  }
  const crumbs = folder ? folder.split("/") : [];
  const reqs = await db().select().from(schema.fileRequests).where(eq(schema.fileRequests.projectId, p.id)).orderBy(desc(schema.fileRequests.createdAt)).limit(20);
  const reqFiles = reqs.length ? await db().select({ requestId: schema.files.requestId, item: schema.files.requestItem }).from(schema.files).where(eq(schema.files.projectId, p.id)) : [];
  const [client] = p.clientId ? await db().select({ name: schema.clients.name, contact: schema.clients.contactName, email: schema.clients.email }).from(schema.clients).where(eq(schema.clients.id, p.clientId)).limit(1) : [];
  const day = (d: Date) => new Intl.DateTimeFormat("es-DO", { dateStyle: "medium", timeZone: "America/Santo_Domingo" }).format(d);
  const requestRows: RequestRow[] = reqs.map((r) => {
    const mine = reqFiles.filter((f) => f.requestId === r.id);
    return {
      id: r.id,
      title: r.title,
      recipient: r.recipientEmail ?? r.recipientName ?? "Sin destinatario",
      link: requestLink(r),
      state: requestState(r),
      status: r.status,
      items: r.items.map((name) => ({ name, got: mine.some((f) => f.item === name) })),
      files: mine.length,
      folderHref: href(r.folder),
      meta: r.completedAt ? `recibido ${timeAgo(r.completedAt)}` : r.viewedAt ? `lo abrió ${timeAgo(r.viewedAt)} · vence ${day(r.expiresAt)}` : r.sentAt ? `enviado ${timeAgo(r.sentAt)} · vence ${day(r.expiresAt)}` : `vence ${day(r.expiresAt)}`,
    };
  });
  return (
    <div className="grid gap-4">
      {hasServer && tabs}
      {!hasServer && can(user.role, "infra.manage") && (
        <p className="text-xs text-muted-foreground">
          ¿El código vive en un servidor o en un hosting con FTP? Configúralo en{" "}
          <Link href={`/proyectos/${p.slug}/ajustes`} className="underline">
            Ajustes del proyecto
          </Link>{" "}
          para verlo y editarlo aquí.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-1 text-sm">
        <Link href={href("")} className="hover:underline">
          Archivos
        </Link>
        {crumbs.map((c, i) => (
          <span key={i} className="flex items-center gap-1">
            <span className="text-muted-foreground">/</span>
            <Link href={href(crumbs.slice(0, i + 1).join("/"))} className="hover:underline">
              {c}
            </Link>
          </span>
        ))}
        <form action={base} className="ml-auto flex gap-1">
          <input type="hidden" name="carpeta" value={folder} />
          {hasServer && <input type="hidden" name="origen" value="documentos" />}
          <Input name="nueva" placeholder="Nueva carpeta" className="h-8 w-40" />
          <Button size="sm" variant="outline" aria-label="Crear carpeta">
            <FolderPlus />
          </Button>
        </form>
      </div>
      <div className={`grid gap-4 ${viewing ? "xl:grid-cols-[1fr_1.2fr]" : ""}`}>
        <div className="grid content-start gap-3">
          {can(user.role, "projects.edit") && <FileRequests projectId={p.id} rows={requestRows} defaults={{ name: client?.contact ?? client?.name ?? "", email: client?.email ?? "" }} />}
          <Uploader projectId={p.id} folder={folder} />
          <Card className="divide-y divide-border">
            {subfolders.map((f) => (
              <Link key={f} href={href(folder ? `${folder}/${f}` : f)} className="flex items-center gap-3 px-4 py-2.5 text-[13px] hover:bg-accent/40">
                <Folder className="size-4 text-warning" /> {f}
              </Link>
            ))}
            {here.map((f) => {
              const k = previewKind(f.name, f.mimeType);
              const Icon = k ? ICONS[k] : File;
              return (
                <div key={f.id} className={`flex items-center gap-3 px-4 py-2.5 text-[13px] ${viewing?.id === f.id ? "bg-accent/50" : ""}`}>
                  <Icon className="size-4 shrink-0 text-muted-foreground" />
                  <Link href={href(folder, `&ver=${f.id}`)} className="min-w-0 flex-1 truncate hover:underline">
                    {f.name}
                  </Link>
                  {f.requestId && <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] text-muted-foreground" title={f.requestItem ? `Lo subió el cliente: ${f.requestItem}` : "Lo subió el cliente"}>Cliente</span>}
                  <span className="hidden text-xs text-muted-foreground sm:inline">{size(f.size)}</span>
                  <span className="hidden w-24 text-right text-xs text-muted-foreground md:inline">{timeAgo(f.createdAt)}</span>
                  <a href={`/api/archivos/${f.id}?dl=1`} className="rounded p-1 hover:bg-accent" aria-label="Descargar">
                    <Download className="size-3.5" />
                  </a>
                </div>
              );
            })}
            {!subfolders.length && !here.length && <p className="p-8 text-center text-sm text-muted-foreground">Carpeta vacía.</p>}
          </Card>
        </div>
        {viewing && (
          <Card className="h-fit overflow-hidden">
            <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
              <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{viewing.name}</span>
              <a href={`/api/archivos/${viewing.id}?dl=1`}>
                <Button size="sm" variant="ghost">
                  <Download />
                </Button>
              </a>
              <Link href={href(folder)} aria-label="Cerrar">
                <Button size="sm" variant="ghost">
                  <X />
                </Button>
              </Link>
            </div>
            <CardContent className="grid gap-3 pt-4">
              {/* eslint-disable-next-line @next/next/no-img-element -- archivo privado servido con sesión */}
              {kind === "image" && <img src={`/api/archivos/${viewing.id}`} alt={viewing.name} className="max-h-[70vh] w-full rounded-lg object-contain" />}
              {kind === "pdf" && <iframe src={`/api/archivos/${viewing.id}`} title={viewing.name} className="h-[75vh] w-full rounded-lg bg-white" />}
              {kind === "video" && <video src={`/api/archivos/${viewing.id}`} controls className="w-full rounded-lg" />}
              {kind === "audio" && <audio src={`/api/archivos/${viewing.id}`} controls className="w-full" />}
              {kind === "text" && text !== null && (
                <pre className="max-h-[70vh] overflow-auto rounded-lg bg-black/40 p-3 font-mono text-[11.5px] leading-5">
                  {text.split("\n").map((l, i) => (
                    <div key={i} className="flex">
                      <span className="mr-4 w-8 shrink-0 select-none text-right text-muted-foreground/60">{i + 1}</span>
                      <span className="whitespace-pre">{l}</span>
                    </div>
                  ))}
                </pre>
              )}
              {!kind && <p className="text-sm text-muted-foreground">Sin vista previa para este tipo de archivo.</p>}
              <form action={renameFile} className="flex flex-wrap gap-2">
                <input type="hidden" name="id" value={viewing.id} />
                <Input name="name" defaultValue={viewing.name} className="h-8 flex-1" />
                <Input name="folder" defaultValue={viewing.folder} placeholder="carpeta/sub" className="h-8 w-40" />
                <Button size="sm" variant="secondary">
                  Guardar
                </Button>
              </form>
              <div className="flex items-center text-xs text-muted-foreground">
                <span>
                  {viewing.mimeType} · {size(viewing.size)} · sha256 {viewing.sha256.slice(0, 12)}…
                </span>
                <DeleteForm title="Eliminar archivo" action={deleteFile} className="ml-auto">
                  <input type="hidden" name="id" value={viewing.id} />
                  <Button size="sm" variant="ghost" className="text-destructive">
                    Borrar
                  </Button>
                </DeleteForm>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
