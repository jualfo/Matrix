"use client";
import { ComposeTools } from "./compose-tools";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, BookText, Loader2, Sparkles, Square } from "lucide-react";
import type { AiProvider } from "@/db/schema";
import { Markdown } from "./markdown";
import { cn } from "@/lib/utils";

type Msg = { id: string; role: "user" | "assistant"; content: string; provider?: AiProvider | null; model?: string | null; error?: string | null; meta?: string };
type ProviderInfo = { id: AiProvider; label: string; color: string; connected: boolean; models: { id: string; label: string }[] };

export function Chat({
  conversationId,
  initial,
  providers,
  defaults,
  prompts,
  projectId,
  projectName,
  suggestions = [],
}: {
  conversationId?: string;
  initial: Msg[];
  providers: ProviderInfo[];
  defaults: { provider: AiProvider; model: string; useContext: boolean };
  prompts: { id: string; title: string; body: string }[];
  projectId?: string | null;
  projectName?: string | null;
  suggestions?: string[];
}) {
  const router = useRouter();
  const [messages, setMessages] = useState<Msg[]>(initial);
  const [text, setText] = useState("");
  const [provider, setProvider] = useState<AiProvider>(defaults.provider);
  const [model, setModel] = useState(defaults.model);
  const [useContext, setUseContext] = useState(defaults.useContext);
  const [busy, setBusy] = useState(false);
  const [showPrompts, setShowPrompts] = useState(false);
  const convRef = useRef<string | undefined>(conversationId);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  const info = providers.find((p) => p.id === provider)!;

  async function send(content?: string) {
    const message = (content ?? text).trim();
    if (!message || message.length > 40000 || busy) return;
    setText("");
    setBusy(true);
    const aid = `a-${Date.now()}`;
    setMessages((m) => [...m, { id: `u-${Date.now()}`, role: "user", content: message }, { id: aid, role: "assistant", content: "", provider, model }]);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const started = Date.now();
    try {
      const res = await fetch("/api/ia/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: convRef.current, message, provider, model: model || null, projectId, useContext }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) throw new Error((await res.text()) || `Error ${res.status}`);
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let isNew = !convRef.current;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i);
          buf = buf.slice(i + 1);
          if (!line) continue;
          const ev = JSON.parse(line);
          if (ev.type === "conversation") {
            if (!convRef.current) isNew = true;
            convRef.current = ev.id;
          } else if (ev.type === "delta") {
            setMessages((m) => m.map((x) => (x.id === aid ? { ...x, content: x.content + ev.text } : x)));
          } else if (ev.type === "done") {
            const u = ev.usage ?? {};
            const meta = [ev.model, u.outputTokens != null ? `${(u.inputTokens ?? 0).toLocaleString()} → ${u.outputTokens.toLocaleString()} tokens` : null, `${((u.durationMs ?? Date.now() - started) / 1000).toFixed(1)} s`]
              .filter(Boolean)
              .join(" · ");
            setMessages((m) => m.map((x) => (x.id === aid ? { ...x, meta } : x)));
          } else if (ev.type === "error") {
            setMessages((m) => m.map((x) => (x.id === aid ? { ...x, error: ev.message } : x)));
          }
        }
      }
      if (isNew && convRef.current) router.replace(`/ia/${convRef.current}`);
      router.refresh();
    } catch (err) {
      if ((err as Error).name !== "AbortError") setMessages((m) => m.map((x) => (x.id === aid ? { ...x, error: (err as Error).message } : x)));
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-6">
          {messages.length === 0 && (
            <div className="grid place-items-center gap-4 py-16 text-center">
              <div className="grid size-12 place-items-center rounded-2xl bg-brand/15">
                <Sparkles className="size-6 text-brand" />
              </div>
              <div>
                <p className="text-lg font-semibold">{projectName ? `IA de ${projectName}` : "¿En qué te ayudo?"}</p>
                <p className="text-sm text-muted-foreground">
                  Usa tus planes de Claude, ChatGPT y Gemini. {useContext ? "Conoce el estado de tus proyectos, cobros y alertas." : ""}
                </p>
              </div>
              {suggestions.length > 0 && (
                <div className="grid w-full max-w-xl gap-2 sm:grid-cols-2">
                  {suggestions.map((s) => (
                    <button key={s} onClick={() => send(s)} className="rounded-xl border border-border p-3 text-left text-[13px] text-muted-foreground hover:bg-accent hover:text-foreground">
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {messages.map((m) =>
            m.role === "user" ? (
              <div key={m.id} className="ml-auto max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-[14px]">
                {m.content}
              </div>
            ) : (
              <div key={m.id} className="grid gap-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="size-2 rounded-full" style={{ background: providers.find((p) => p.id === m.provider)?.color ?? "var(--brand)" }} />
                  {providers.find((p) => p.id === m.provider)?.label ?? "IA"}
                  {m.meta && <span className="text-[11px]">· {m.meta}</span>}
                </div>
                {m.content ? <Markdown text={m.content} /> : !m.error && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
                {m.error && <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{m.error}</p>}
              </div>
            ),
          )}
          <div ref={endRef} />
        </div>
      </div>

      <div className="border-t border-border bg-background/80 px-4 py-3 backdrop-blur">
        <div className="mx-auto w-full max-w-3xl">
          <div className="relative rounded-2xl border border-border bg-card focus-within:border-ring">
            <ComposeTools text={text} setText={setText} busy={busy} />
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              rows={Math.min(8, Math.max(2, text.split("\n").length))}
              placeholder={info.connected ? `Escribe a ${info.label}…` : `${info.label} no está conectado: ve a Conexiones`}
              className="w-full resize-none bg-transparent px-4 pt-3 text-[14px] outline-none placeholder:text-muted-foreground"
            />
            <div className="flex flex-wrap items-center gap-2 px-3 pb-2.5">
              <div className="flex max-w-full flex-wrap rounded-lg border border-border p-0.5">
                {providers.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setProvider(p.id);
                      setModel("");
                    }}
                    title={p.connected ? p.label : `${p.label} (sin conectar)`}
                    className={cn("flex items-center gap-1.5 rounded-md px-2 py-1 text-xs", provider === p.id ? "bg-accent font-medium text-foreground" : "text-muted-foreground", !p.connected && "opacity-50")}
                  >
                    <span className="size-2 rounded-full" style={{ background: p.color }} />
                    {p.label}
                  </button>
                ))}
              </div>
              {info.models.length > 1 && (
                <select value={model} onChange={(e) => setModel(e.target.value)} className="h-7 rounded-md border border-border bg-background px-2 text-xs">
                  {info.models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              )}
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground" title="Añade el estado de tus proyectos, tareas, cobros y alertas">
                <input type="checkbox" checked={useContext} onChange={(e) => setUseContext(e.target.checked)} className="accent-emerald-500" />
                Contexto de Matrix
              </label>
              {projectName && <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">Proyecto: {projectName}</span>}
              <div className="relative">
                <button type="button" onClick={() => setShowPrompts(!showPrompts)} className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent">
                  <BookText className="size-3.5" /> Prompts
                </button>
                {showPrompts && (
                  <div className="absolute bottom-9 left-0 z-20 max-h-72 w-72 overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-xl">
                    {prompts.length === 0 && <p className="p-2 text-xs text-muted-foreground">Guarda prompts en IA 360 › Prompts.</p>}
                    {prompts.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => {
                          setText((t) => (t ? `${t}\n\n${p.body}` : p.body));
                          setShowPrompts(false);
                        }}
                        className="block w-full rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-accent"
                      >
                        {p.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {busy ? (
                <button onClick={() => abortRef.current?.abort()} className="ml-auto grid size-8 place-items-center rounded-full bg-foreground text-background" aria-label="Detener">
                  <Square className="size-3.5" />
                </button>
              ) : (
                <button
                  onClick={() => send()}
                  disabled={!text.trim() || !info.connected}
                  className="ml-auto grid size-8 place-items-center rounded-full bg-foreground text-background disabled:opacity-30"
                  aria-label="Enviar"
                >
                  <ArrowUp className="size-4" />
                </button>
              )}
            </div>
          </div>
          <p className="mt-1.5 text-center text-[11px] text-muted-foreground">Usa el límite de tu plan. La IA puede equivocarse: revisa lo importante.</p>
        </div>
      </div>
    </div>
  );
}
