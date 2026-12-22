"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";
import type { AiProvider } from "@/db/schema";
import { Markdown } from "./markdown";
import { ChatComposer, MAX_MESSAGE } from "./chat-composer";
import { AgentRun } from "@/components/arc/blocks/agent-run/agent-run";
import type { RunStep } from "@/components/arc/blocks/agent-run/agent-run-types";
import { CopyButton } from "@/components/arc/copy-button/copy-button";
import { FeedbackActions } from "@/components/arc/response-feedback/response-feedback";
import { rateAiMessage } from "@/lib/actions/ai";
import { AnthropicMark, GeminiColorMark, OpenaiMark } from "@/components/arc/provider-status/provider-status-marks";

type Run = { task: string; startedAt: number; endedAt?: number; steps: RunStep[] };
const MARKS = { claude: AnthropicMark, codex: OpenaiMark, gemini: GeminiColorMark } as const;

type Msg = { id: string; role: "user" | "assistant"; content: string; provider?: AiProvider | null; model?: string | null; error?: string | null; meta?: string; savedId?: string; rating?: "up" | "down" | null };
type ProviderInfo = { id: AiProvider; label: string; color: string; connected: boolean; models: { id: string; label: string }[] };

export function Chat({
  conversationId,
  initial,
  providers,
  defaults,
  prompts,
  projects = [],
  projectId,
  projectName,
  suggestions = [],
}: {
  conversationId?: string;
  initial: Msg[];
  providers: ProviderInfo[];
  defaults: { provider: AiProvider; model: string; useContext: boolean };
  prompts: { id: string; title: string; body: string }[];
  projects?: { id: string; name: string }[];
  projectId?: string | null;
  projectName?: string | null;
  suggestions?: string[];
}) {
  const router = useRouter();
  const [messages, setMessages] = useState<Msg[]>(initial);
  const [provider, setProvider] = useState<AiProvider>(defaults.provider);
  const [model, setModel] = useState(defaults.model);
  const [useContext, setUseContext] = useState(defaults.useContext);
  const [busy, setBusy] = useState(false);
  // El proceso de cada respuesta de esta sesión (contexto, conexión, razonamiento, escritura, guardado).
  const [runs, setRuns] = useState<Record<string, Run>>({});
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [busy]);
  const convRef = useRef<string | undefined>(conversationId);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  const info = providers.find((p) => p.id === provider);

  async function send(content: string, mentionedProject?: string | null) {
    const message = content.trim();
    if (!message || message.length > MAX_MESSAGE || busy || !info?.connected) return;
    setBusy(true);
    const aid = `a-${Date.now()}`;
    setMessages((m) => [...m, { id: `u-${Date.now()}`, role: "user", content: message }, { id: aid, role: "assistant", content: "", provider, model }]);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const started = Date.now();
    setRuns((r) => ({ ...r, [aid]: { task: message.split("\n")[0].slice(0, 140), startedAt: started, steps: [] } }));
    const upsert = (st: Partial<RunStep> & { id: string }) =>
      setRuns((r) => {
        const run = r[aid];
        if (!run) return r;
        const i = run.steps.findIndex((x) => x.id === st.id);
        const steps = i < 0 ? [...run.steps, { verb: "", doneVerb: "", mark: "think", status: "running", ...st } as RunStep] : run.steps.map((x, j) => (j === i ? ({ ...x, ...st } as RunStep) : x));
        return { ...r, [aid]: { ...run, steps } };
      });
    try {
      const res = await fetch("/api/ia/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: convRef.current, message, provider, model: model || null, projectId: mentionedProject ?? projectId, useContext }),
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
          } else if (ev.type === "step") {
            upsert(ev.step);
          } else if (ev.type === "delta") {
            setMessages((m) => m.map((x) => (x.id === aid ? { ...x, content: x.content + ev.text } : x)));
          } else if (ev.type === "done") {
            const u = ev.usage ?? {};
            const meta = [ev.model, u.outputTokens != null ? `${(u.inputTokens ?? 0).toLocaleString()} → ${u.outputTokens.toLocaleString()} tokens` : null, `${((u.durationMs ?? Date.now() - started) / 1000).toFixed(1)} s`]
              .filter(Boolean)
              .join(" · ");
            setMessages((m) => m.map((x) => (x.id === aid ? { ...x, meta, savedId: ev.id } : x)));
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
      setRuns((r) => (r[aid] ? { ...r, [aid]: { ...r[aid], endedAt: Date.now(), steps: r[aid].steps.map((x) => (x.status === "running" ? { ...x, status: "rejected" as const } : x)) } } : r));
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
                {runs[m.id] && runs[m.id].steps.length > 0 && (() => {
                  const run = runs[m.id];
                  const prov = (m.provider ?? "claude") as AiProvider;
                  const Mark = MARKS[prov];
                  return (
                    <AgentRun
                      className="my-1"
                      task={run.task}
                      model={{ name: [providers.find((p) => p.id === prov)?.label, m.model].filter(Boolean).join(" · "), mark: <Mark width={14} height={14} /> }}
                      run={{ status: run.endedAt ? "done" : "working", elapsedMs: (run.endedAt ?? now) - run.startedAt, steps: run.steps }}
                      autoPlay={false}
                      hideRestart
                    />
                  );
                })()}
                {m.content ? <Markdown text={m.content} /> : !m.error && !runs[m.id]?.steps.length && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
                {m.error && <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{m.error}</p>}
                {m.content && !m.error && (m.savedId ?? (m.id.startsWith("a-") ? null : m.id)) && (
                  <FeedbackActions
                    className="-ml-1"
                    leading={<CopyButton value={m.content} label="Copiar respuesta" iconOnly variant="plain" />}
                    messageId={m.savedId ?? m.id}
                    defaultRating={m.rating ?? null}
                    negativeReasons={["Incorrecta", "No siguió lo que pedí", "Incompleta", "Muy larga", "Datos desactualizados"]}
                    positiveReasons={["Correcta", "Clara", "Útil", "Rápida"]}
                    commentPlaceholder="¿Qué podría mejorar? (opcional)"
                    thanksMessage="Gracias, quedó guardado"
                    privacyNote={null}
                    onFeedback={async (e) => {
                      await rateAiMessage({ id: e.messageId!, rating: e.rating, reasons: e.reasons, comment: e.comment });
                    }}
                  />
                )}
              </div>
            ),
          )}
          <div ref={endRef} />
        </div>
      </div>

      <div className="border-t border-border bg-background/80 px-4 py-3 backdrop-blur">
        <div className="mx-auto grid w-full max-w-3xl gap-1.5">
          <ChatComposer
            providers={providers}
            provider={provider}
            model={model}
            onModel={(p, m) => {
              setProvider(p);
              setModel(m);
            }}
            prompts={prompts}
            projects={projects}
            useContext={useContext}
            onUseContext={setUseContext}
            busy={busy}
            onSend={(message, mentioned) => send(message, mentioned)}
            onStop={() => abortRef.current?.abort()}
          />
          <p className="text-center text-[11px] text-muted-foreground">
            {projectName ? `Proyecto: ${projectName} · ` : ""}Usa el límite de tu plan. La IA puede equivocarse: revisa lo importante.
          </p>
        </div>
      </div>
    </div>
  );
}
