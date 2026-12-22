"use client";
import Link from "next/link";
import { useEffectEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Check, Send, Undo2 } from "lucide-react";
import type { Draft, Snapshot } from "@/lib/mail/drafts";
import { replyHandoffKey, textToHtml } from "@/lib/ai/reply";
import { syncDraft } from "@/lib/actions/mail-draft";
import { sendComposed } from "@/lib/actions/mail";
import { Input, Select } from "@/components/ui/input";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { Button } from "@/components/ui/button";
import { FileDropzone } from "@/components/arc/file-dropzone/file-dropzone";
import { RichTextEditor, type RichTextEditorHandle } from "@/components/arc/rich-text-editor/rich-text-editor";
import { EmojiButton } from "@/components/ui/emoji-button";

export type ComposerDefaults = {
  accountId?: string;
  to?: string;
  cc?: string;
  subject?: string;
  body?: string;
  inReplyTo?: string;
  references?: string;
  threadId?: string;
};

type Props = {
  accounts: { id: string; email: string; label: string; isDefault: boolean; signature?: string | null }[];
  defaults: ComposerDefaults;
  draftKey: string;
  /** Correo al que se responde: puede traer un borrador de IA desde el lector. */
  replyId?: string;
  snapshot: Snapshot | null;
};
const subscribe = () => () => {};
export function Composer(props: Props) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const [version, setVersion] = useState(0);
  return ready ? <MessageForm key={version} {...props} snapshot={version ? null : props.snapshot} reset={() => setVersion(v => v + 1)} /> : <p role="status">Preparando editor…</p>;
}

function MessageForm({ accounts, defaults, draftKey, replyId, snapshot, reset }: Props & { reset: () => void }) {
  const [scheduled, setScheduled] = useState("");
  const [later, setLater] = useState(false);
  const [discard, setDiscard] = useState(false);
  const revision = useRef(snapshot?.revision ?? null);
  const pendingDraft = useRef<Draft | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chain = useRef(Promise.resolve(true));
  const [draft] = useState<Draft | null>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(draftKey) ?? "null");
      if (snapshot && accounts.some(a => a.id === snapshot.draft.accountId) && saved?.baseRevision !== snapshot.revision) return snapshot.draft;
      if (saved && accounts.some(a => a.id === saved.accountId) &&
          ["to", "cc", "subject", "html"].every(k => typeof saved[k] === "string") &&
          Array.isArray(saved.attachments) && saved.attachments.every((n: unknown) => typeof n === "string")) {
        return saved;
      }
    } catch { /* El navegador puede bloquear el almacenamiento. */ }
    return snapshot && accounts.some(a => a.id === snapshot.draft.accountId) ? snapshot.draft : null;
  });
  const [aiText] = useState(() => {
    if (!replyId) return "";
    try { return sessionStorage.getItem(replyHandoffKey(replyId)) ?? ""; } catch { return ""; }
  });
  const [fields, setFields] = useState({
    accountId: draft?.accountId ?? defaults.accountId ?? accounts.find(a => a.isDefault)?.id ?? accounts[0].id,
    to: draft?.to ?? defaults.to ?? "",
    cc: draft?.cc ?? defaults.cc ?? "",
    subject: draft?.subject ?? defaults.subject ?? "",
  });
  const [showCc, setShowCc] = useState(!!fields.cc);
  const [files, setFiles] = useState<File[]>([]);
  const [missing, setMissing] = useState<string[]>(draft?.attachments ?? []);
  const [notice, setNotice] = useState(draft ? "Borrador recuperado" : "");
  const [error, setError] = useState("");
  const [phase, setPhase] = useState<"edit" | "waiting" | "sending" | "sent" | "discarding">("edit");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editor = useRef<RichTextEditorHandle>(null);
  // Última posición del cursor en el mensaje, para insertar emojis donde estabas escribiendo.
  const lastRange = useRef<Range | null>(null);
  useEffect(() => {
    const onSel = () => {
      const sel = window.getSelection();
      const el = editor.current?.element;
      if (sel?.rangeCount && el?.contains(sel.anchorNode)) lastRange.current = sel.getRangeAt(0).cloneRange();
    };
    document.addEventListener("selectionchange", onSel);
    return () => document.removeEventListener("selectionchange", onSel);
  }, []);
  const mounted = useRef(false);
  const flushOnExit = useEffectEvent(() => { if (pendingDraft.current) void flush(); });
  // El borrador de IA se recoge una vez y queda guardado como cualquier otro cambio.
  const keepAiText = useEffectEvent(() => {
    if (!aiText || !replyId) return;
    try { sessionStorage.removeItem(replyHandoffKey(replyId)); } catch { /* Sin caché local. */ }
    save();
  });
  useEffect(() => {
    mounted.current = true;
    const kept = setTimeout(() => keepAiText(), 0);
    return () => {
      mounted.current = false;
      clearTimeout(kept);
      if (timer.current) clearTimeout(timer.current);
      flushOnExit();
    };
  }, []);

  function flush(remove = false) {
    if (debounce.current) clearTimeout(debounce.current);
    const value = pendingDraft.current;
    pendingDraft.current = null;
    if (!value && !remove) return chain.current;
    chain.current = chain.current.then(async () => {
      try {
        const result = await syncDraft(draftKey, revision.current, remove ? null : value);
        if (result.conflict) {
          setNotice("Sin sincronizar");
          setError("El borrador cambió en otro dispositivo. Copia tus cambios antes de recargar.");
          return false;
        }
        revision.current = result.revision;
        if (!pendingDraft.current) {
          try { sessionStorage.removeItem(draftKey); } catch { /* Sin caché local. */ }
          setNotice(remove ? "" : "Sincronizado · sin archivos");
        }
        return true;
      } catch {
        setNotice("Sin sincronizar");
        return false;
      }
    });
    return chain.current;
  }
  function save(next = fields, attached = files, pending = missing) {
    if (!mounted.current || !editor.current) return;
    const value = { ...next, html: editor.current.getHTML(), attachments: [...pending, ...attached.map(f => f.name)] };
    pendingDraft.current = value;
    try { sessionStorage.setItem(draftKey, JSON.stringify({ ...value, baseRevision: revision.current })); } catch { /* Se intenta guardar en Matrix. */ }
    setNotice("Guardando…");
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => void flush(), 700);
  }
  function update(event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    const next = { ...fields, [event.target.name]: event.target.value };
    setFields(next);
    save(next);
  }
  const signature = accounts.find(a => a.id === fields.accountId)?.signature;
  const invalid = later && files.reduce((n, f) => n + f.size, 0) > 5 * 1024 * 1024 ? "Para programar, reduce los adjuntos a 5 MB." : files.some(f => !f.size) ? "Quita los archivos vacíos." :
    files.reduce((sum, f) => sum + f.size, 0) > 20 * 1024 * 1024 ? "Los adjuntos superan los 20 MB." : "";
  function queue(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phase !== "edit" || timer.current || invalid || missing.length || !editor.current) return;
    const data = new FormData(event.currentTarget);
    if (later) {
      const at = new Date(scheduled + ":00-04:00");
      if (!Number.isFinite(at.getTime()) || at.getTime() <= Date.now() + 5000) {
        setError("Elige una fecha y hora futuras en Santo Domingo.");
        return;
      }
      data.set("scheduled", at.toISOString());
    }
    data.set("body", editor.current.getText());
    data.set("html", editor.current.getHTML());
    if (fields.accountId === defaults.accountId) {
      for (const key of ["inReplyTo", "references", "threadId"] as const) {
        if (defaults[key]) data.set(key, defaults[key]);
      }
    }
    files.forEach(f => data.append("files", f));
    setError("");
    setPhase("waiting");
    timer.current = setTimeout(async () => {
      timer.current = null;
      setPhase("sending");
      try {
        const result = await sendComposed(undefined, data);
        if (result?.ok) {
          const cleared = await flush(true);
          if (!cleared) setError("El borrador no se pudo retirar de Matrix.");
          setPhase("sent");
          return;
        }
        setError(Object.values(result?.fieldErrors ?? {})[0] || result?.error || "No se pudo enviar.");
      } catch { setError("No se pudo confirmar el envío. Revisa Enviados antes de reintentar."); }
      setPhase("edit");
    }, 5000);
  }
  if (phase === "sent") return <p role="status" className="flex items-center gap-2 text-success"><Check /> {later ? <Link className="underline" href="/correo/programados">Correo programado. Ver envíos</Link> : "Correo enviado."} {error}</p>;
  const locked = phase !== "edit";
  const initial = (aiText ? textToHtml(aiText) + "<br><br>" : "") + (draft?.html ?? textToHtml(defaults.body ?? ""));
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3">
      <div inert={locked} className="grid min-w-0 grid-cols-1 gap-3">
        <form id="mail-compose" onSubmit={queue} className="grid grid-cols-[3.25rem_minmax(0,1fr)] items-center gap-2 text-xs text-muted-foreground [&_input]:min-w-0 [&_input]:text-foreground">
          <label htmlFor="sender">De</label>
          <Select id="sender" className="min-w-0 truncate text-foreground" name="accountId" value={fields.accountId} onChange={update}>
            {accounts.map(a => <option key={a.id} value={a.id}>{a.label} · {a.email}</option>)}
          </Select>
          <label htmlFor="recipient">Para</label>
          <div className="flex min-w-0 gap-1">
            <Input id="recipient" name="to" value={fields.to} onChange={update} required minLength={3} placeholder="correo@ejemplo.com" />
            {!showCc && <Button type="button" variant="ghost" size="icon" className="shrink-0" onClick={() => setShowCc(true)}>CC</Button>}
          </div>
          {showCc && <><label htmlFor="copy">CC</label><Input id="copy" name="cc" value={fields.cc} onChange={update} /></>}
          <label htmlFor="subject">Asunto</label>
          <Input id="subject" name="subject" value={fields.subject} onChange={update} maxLength={300} />
        </form>
        {defaults.inReplyTo && <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>Respuesta al hilo</span>
          <Button type="button" size="sm" variant="outline" onClick={() => {
            const current = editor.current;
            if (!current?.element) return;
            current.focus();
            const range = document.createRange();
            range.selectNodeContents(current.element);
            range.collapse(true);
            const selection = window.getSelection();
            selection?.removeAllRanges();
            selection?.addRange(range);
            current.element.scrollIntoView({ block: "start" });
          }}>Escribir al principio</Button>
        </div>}
        <div className="relative min-w-0 rounded-xl border border-border p-3 pr-10 focus-within:border-ring">
          <EmojiButton className="absolute right-2 top-2 grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground" onPick={(emoji) => {
            const el = editor.current?.element;
            if (!el) return;
            el.focus();
            const sel = window.getSelection();
            if (lastRange.current && sel) { sel.removeAllRanges(); sel.addRange(lastRange.current); }
            document.execCommand("insertText", false, emoji);
          }} />
          <RichTextEditor ref={editor} defaultValue={initial} onChange={() => save()}
            aria-label="Mensaje" placeholder="Escribe tu mensaje…" blockHint="Escribe / para insertar un bloque" />
        </div>
        {signature && <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Firma que se añadirá al enviar</summary>
          <p className="mt-2 whitespace-pre-wrap border-l pl-3 [overflow-wrap:anywhere]">{signature}</p>
        </details>}
        <FileDropzone label="Adjuntar archivos" description="Arrastra o toca para elegir" dropLabel="Suelta aquí"
          maxFiles={20} note="Hasta 20 archivos · 20 MB en total" onFilesChange={next => {
            setFiles(next);
            const pending = missing.filter(name => !next.some(f => f.name === name));
            setMissing(pending);
            save(fields, next, pending);
          }} />
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={later} onChange={e => setLater(e.target.checked)} />Programar envío</label>
          {later && <label className="grid min-w-0 gap-1 text-xs text-muted-foreground">
            Hora de Santo Domingo · hasta 5 MB
            <Input form="mail-compose" className="min-w-0 max-w-full text-foreground" type="datetime-local" required value={scheduled} onChange={e => setScheduled(e.target.value)} />
          </label>}
        </div>
        {!!missing.length && <div className="text-sm [overflow-wrap:anywhere]">
          Vuelve a adjuntar {missing.join(", ")}.
          <Button type="button" variant="link" onClick={() => { setMissing([]); save(fields, files, []); }}>Omitir pendientes</Button>
        </div>}
      </div>
      {(invalid || error) && <p role="alert" className="text-sm text-destructive [overflow-wrap:anywhere]">{invalid || error}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2 rounded-xl border bg-muted/30 p-2">
        <span role="status" className="mr-auto text-xs text-muted-foreground">{phase === "waiting" ? (later ? "Se programará en 5 segundos" : "Se enviará en 5 segundos") : notice}</span>
        {!locked && notice && <Button variant="ghost" type="button" onClick={() => setDiscard(true)}>Descartar</Button>}
        <ConfirmDelete open={discard} title="¿Descartar este borrador?" onClose={() => setDiscard(false)} onConfirm={async () => {
          setPhase("discarding");
          if (!await flush(true)) { setPhase("edit"); setError("No se pudo descartar. Comprueba si hay cambios en otro dispositivo."); return; }
          reset();
        }} />
        {phase === "waiting" ?
          <Button type="button" variant="outline" onClick={() => {
            if (!timer.current) return;
            clearTimeout(timer.current);
            timer.current = null;
            setPhase("edit");
          }}><Undo2 /> Deshacer</Button> :
          <Button form="mail-compose" type="submit" disabled={locked || !!invalid || !!missing.length}><Send /> {phase === "discarding" ? "Descartando…" : locked ? (later ? "Programando…" : "Enviando…") : later ? "Programar" : "Enviar"}</Button>}
      </div>
    </div>
  );
}
