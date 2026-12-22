"use client";
import { useMemo, useRef, useState } from "react";
import { EmojiButton, insertAtCursor } from "@/components/ui/emoji-button";
import { useReducedMotion } from "motion/react";
import { Composer, type ComposerDraft } from "@/components/arc/blocks/ai-composer/composer";
import type { ComposerModel, ContextItem, SlashCommand } from "@/components/arc/blocks/ai-composer/composer-data";
import type { AiProvider } from "@/db/schema";

type ProviderInfo = { id: AiProvider; label: string; color: string; connected: boolean; models: { id: string; label: string }[] };

export const MAX_MESSAGE = 40_000;
const MARK: Record<AiProvider, ComposerModel["mark"]> = { claude: "claude", codex: "openai", gemini: "gemini" };
const NOTES: Record<string, string> = {
  "claude:": "El modelo que elige tu plan",
  "claude:sonnet": "Rápido y capaz para casi todo",
  "claude:opus": "El más capaz, para lo difícil",
  "claude:haiku": "El más rápido, para lo sencillo",
  "codex:": "El modelo de tu plan de ChatGPT",
  "gemini:": "El modelo que elige tu cuenta",
  "gemini:gemini-2.5-pro": "Razona mejor, contexto enorme",
  "gemini:gemini-2.5-flash": "Rápido y ligero",
};
/** Comandos de siempre de IA 360; los prompts guardados se añaden detrás. */
const BUILT_IN: SlashCommand[] = [
  { id: "resumir", label: "/resumir", hint: "Resume en cinco puntos", body: "Resume en cinco puntos el siguiente contenido." },
  { id: "tareas", label: "/tareas", hint: "Extrae tareas con responsable y fecha", body: "Extrae tareas con responsable y fecha cuando estén indicados." },
  { id: "tabla", label: "/tabla", hint: "Organiza la información en una tabla", body: "Organiza la información en una tabla Markdown." },
];

export const modelId = (provider: AiProvider, model: string) => `${provider}:${model}`;
const slug = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "prompt";

export function composerModels(providers: ProviderInfo[]): ComposerModel[] {
  return providers.flatMap((p) =>
    p.models.map((m) => ({
      id: modelId(p.id, m.id),
      name: m.id ? `${p.label} ${m.label}` : p.label,
      short: m.id ? m.label : p.label,
      note: p.connected ? (NOTES[modelId(p.id, m.id)] ?? `${p.label} ${m.label}`) : "Sin conectar: ve a IA › Conexiones",
      mark: MARK[p.id],
      disabled: !p.connected,
    })),
  );
}

export function composerCommands(prompts: { id: string; title: string; body: string }[]): SlashCommand[] {
  const taken = new Set(BUILT_IN.map((c) => c.id));
  return [
    ...BUILT_IN,
    ...prompts.map((p) => {
      let id = slug(p.title);
      while (taken.has(id)) id = `${id}-2`;
      taken.add(id);
      return { id, label: `/${id}`, hint: p.title, body: p.body };
    }),
  ];
}

/** El mensaje que llega al modelo: el texto y, debajo, cada archivo o texto pegado. */
export function composeMessage(draft: ComposerDraft) {
  const files = draft.attachments.filter((a) => a.text).map((a) => `\n\nArchivo ${a.name}\n${a.text}`);
  return (draft.text + files.join("")).trim();
}

export function ChatComposer({
  providers,
  provider,
  model,
  onModel,
  prompts,
  projects,
  useContext,
  onUseContext,
  busy,
  onSend,
  onStop,
}: {
  providers: ProviderInfo[];
  provider: AiProvider;
  model: string;
  onModel: (provider: AiProvider, model: string) => void;
  prompts: { id: string; title: string; body: string }[];
  projects: { id: string; name: string }[];
  useContext: boolean;
  onUseContext: (on: boolean) => void;
  busy: boolean;
  onSend: (message: string, projectId: string | null) => void;
  onStop: () => void;
}) {
  const reduced = useReducedMotion() ?? false;
  const [notice, setNotice] = useState("");
  const wrap = useRef<HTMLDivElement>(null);
  const models = useMemo(() => composerModels(providers), [providers]);
  const commands = useMemo(() => composerCommands(prompts), [prompts]);
  const contexts: ContextItem[] = useMemo(() => projects.map((p) => ({ id: p.id, label: p.name, group: "Proyectos", meta: "Usar su contexto", kind: "project" })), [projects]);
  const current = models.find((m) => m.id === modelId(provider, model)) ?? models[0];
  const info = providers.find((p) => p.id === provider);
  return (
    <div className="relative" ref={wrap}>
      <Composer
        extra={
          <span className="hidden md:inline-flex">
            <EmojiButton
              onPick={(e) => {
                const ta = wrap.current?.querySelector("textarea");
                if (ta) insertAtCursor(ta, e);
              }}
            />
          </span>
        }
        models={models}
        model={current}
        effort="medium"
        onModel={(id) => {
          const i = id.indexOf(":");
          onModel(id.slice(0, i) as AiProvider, id.slice(i + 1));
        }}
        onEffort={() => {}}
        commands={commands}
        contexts={contexts}
        toggle={{ label: "Contexto de Matrix", tip: useContext ? "La IA ve tus proyectos, tareas, cobros y alertas" : "Añadir tus proyectos, tareas, cobros y alertas", on: useContext, onToggle: () => onUseContext(!useContext) }}
        busy={busy}
        progress={null}
        progressSeconds={0}
        run={0}
        placeholder={info?.connected ? `Escribe a ${info.label}… (/ comandos, @ proyectos)` : `${info?.label ?? "Este modelo"} no está conectado: ve a Conexiones`}
        maxLength={MAX_MESSAGE}
        reduced={reduced}
        disabled={!info?.connected}
        onSubmit={(draft) => {
          const mentioned = contexts.find((c) => draft.tokens.includes(`@${c.label}`));
          onSend(composeMessage(draft), mentioned?.id ?? null);
        }}
        onStop={onStop}
        announce={setNotice}
      />
      <p className="sr-only" role="status" aria-live="polite">
        {notice}
      </p>
    </div>
  );
}
