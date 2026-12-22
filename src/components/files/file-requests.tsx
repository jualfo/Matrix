"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, FolderInput, Mail, Send, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { FormError } from "@/components/ui/form-error";
import { createFileRequest, deleteFileRequest, resendFileRequest, setFileRequestOpen } from "@/lib/actions/file-requests";

export type RequestRow = {
  id: string;
  title: string;
  recipient: string;
  link: string | null;
  state: { label: string; tone: "neutral" | "success" | "info" | "warning" | "danger" };
  status: "open" | "completed" | "closed";
  items: { name: string; got: boolean }[];
  files: number;
  folderHref: string;
  meta: string;
};

function CopyLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={async () => {
        await navigator.clipboard.writeText(link).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }}
    >
      <Copy /> {copied ? "Copiado" : "Copiar enlace"}
    </Button>
  );
}

function NewRequest({ projectId, defaults }: { projectId: string; defaults: { name: string; email: string } }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [made, setMade] = useState<null | { link: string; sent: boolean; warn?: string }>(null);
  const [send, setSend] = useState(!!defaults.email);
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) {
          setMade(null);
          setError("");
        }
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm">
          <FolderInput /> Solicitar documentos
        </Button>
      </DialogTrigger>
      <DialogContent title="Solicitar documentos al cliente" description="Crea un enlace privado donde el cliente sube lo que necesitas. Los archivos llegan a esta sección." className="max-w-xl">
        {made ? (
          <div className="grid gap-3">
            <p className="text-sm">{made.sent ? "Listo: le enviamos el correo con el botón para subir los documentos." : "Enlace creado. Cópialo y compártelo por WhatsApp o donde prefieras."}</p>
            {made.warn && <FormError>{made.warn}</FormError>}
            <div className="flex gap-2">
              <Input readOnly value={made.link} className="flex-1 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
              <CopyLink link={made.link} />
            </div>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cerrar
            </Button>
          </div>
        ) : (
          <form
            className="grid gap-3"
            action={(fd) =>
              start(async () => {
                setError("");
                const r = await createFileRequest({
                  projectId,
                  title: String(fd.get("title") ?? ""),
                  items: String(fd.get("items") ?? ""),
                  message: String(fd.get("message") ?? ""),
                  recipientName: String(fd.get("recipientName") ?? ""),
                  recipientEmail: String(fd.get("recipientEmail") ?? ""),
                  days: Number(fd.get("days") ?? 14),
                  folder: String(fd.get("folder") ?? ""),
                  sendEmail: send,
                });
                if (!r.ok || !r.link) return setError(r.error ?? "No se pudo crear");
                setMade({ link: r.link, sent: send && !r.error, warn: r.error });
                router.refresh();
              })
            }
          >
            <Field label="Qué pides">
              <Input name="title" required placeholder="Contenido para la web" />
            </Field>
            <Field label="Documentos" hint="Uno por línea. Cada uno tendrá su espacio para subirlo.">
              <Textarea name="items" rows={5} placeholder={"Logo en alta calidad\nFotos del local\nTextos de «Quiénes somos»\nRNC o cédula"} />
            </Field>
            <Field label="Mensaje (opcional)">
              <Textarea name="message" rows={2} placeholder="Hola, para avanzar con la web necesitamos…" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nombre del cliente">
                <Input name="recipientName" defaultValue={defaults.name} />
              </Field>
              <Field label="Correo del cliente">
                <Input name="recipientEmail" type="email" defaultValue={defaults.email} onChange={(e) => setSend(!!e.currentTarget.value)} />
              </Field>
              <Field label="Días para subirlos">
                <Input name="days" type="number" min={1} max={90} defaultValue={14} />
              </Field>
              <Field label="Carpeta (opcional)" hint="Por defecto: Del cliente/<qué pides>">
                <Input name="folder" placeholder="Del cliente" />
              </Field>
            </div>
            <Checkbox checked={send} onChange={(e) => setSend(e.target.checked)}>
              Enviar por correo con el botón «Subir los documentos»
            </Checkbox>
            {error && <FormError>{error}</FormError>}
            <Button type="submit" loading={pending} disabled={pending}>
              {send ? <Send /> : <FolderInput />} {send ? "Crear y enviar" : "Crear enlace"}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Solicitudes de documentos del proyecto: crear, copiar el enlace, reenviar, cerrar. */
export function FileRequests({ projectId, rows, defaults }: { projectId: string; rows: RequestRow[]; defaults: { name: string; email: string } }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const run = (fn: () => Promise<{ error?: string; ok?: boolean }>, ask?: string) =>
    start(async () => {
      if (ask && !window.confirm(ask)) return;
      setError("");
      const r = await fn();
      if (r.error) setError(r.error);
      router.refresh();
    });
  return (
    <Card className="grid gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-medium">Documentos del cliente</h2>
          <p className="text-xs text-muted-foreground">Pídele al cliente lo que necesitas con un enlace para subirlo.</p>
        </div>
        <NewRequest projectId={projectId} defaults={defaults} />
      </div>
      {error && <FormError>{error}</FormError>}
      {rows.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {rows.map((r) => (
            <li key={r.id} className="grid gap-2 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <a href={r.folderHref} className="min-w-0 flex-1 truncate text-[13px] font-medium hover:underline">
                  {r.title}
                </a>
                <Badge tone={r.state.tone}>{r.state.label}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                {r.recipient} · {r.meta} · {r.files} archivo{r.files === 1 ? "" : "s"}
              </p>
              {r.items.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {r.items.map((it) => (
                    <Badge key={it.name} tone={it.got ? "success" : "neutral"}>
                      {it.got ? "✓ " : ""}
                      {it.name}
                    </Badge>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-1.5">
                {r.link && r.status !== "closed" && <CopyLink link={r.link} />}
                {r.status !== "closed" && r.recipient.includes("@") && (
                  <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => resendFileRequest(r.id))}>
                    <Mail /> Reenviar
                  </Button>
                )}
                {r.status === "closed" ? (
                  <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => setFileRequestOpen(r.id, true, 14))}>
                    Abrir de nuevo (14 días)
                  </Button>
                ) : (
                  <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => setFileRequestOpen(r.id, false), "¿Cerrar el enlace? El cliente ya no podrá subir archivos.")}>
                    Cerrar enlace
                  </Button>
                )}
                <Button size="sm" variant="ghost" className="ml-auto text-destructive" disabled={pending} aria-label="Borrar solicitud" onClick={() => run(() => deleteFileRequest(r.id), "¿Borrar la solicitud? El enlace deja de funcionar; los archivos recibidos se quedan.")}>
                  <Trash2 />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
