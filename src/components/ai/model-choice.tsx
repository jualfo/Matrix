"use client";
import { ModelPicker } from "@/components/arc/blocks/model-picker/model-picker";
import type { PickerModel, PickerProvider } from "@/components/arc/blocks/model-picker/model-picker-data";
import { ClaudeMark, GeminiColorMark, OpenaiMark } from "@/components/arc/blocks/model-picker/model-picker-marks";
import type { AiProvider } from "@/db/schema";

type ProviderInfo = { id: AiProvider; label: string; color: string; connected: boolean; models: { id: string; label: string }[] };

const MARKS: Record<AiProvider, PickerProvider["mark"]> = { claude: ClaudeMark, codex: OpenaiMark, gemini: GeminiColorMark };
const CONTEXT: Record<AiProvider, number> = { claude: 200_000, codex: 400_000, gemini: 1_000_000 };
const NOTES: Record<string, string> = {
  "claude:": "El modelo que elige tu plan de Claude",
  "claude:sonnet": "Rápido y capaz para casi todo",
  "claude:opus": "El más capaz, para lo difícil",
  "claude:haiku": "El más rápido, para lo sencillo",
  "codex:": "El modelo de tu plan de ChatGPT",
  "gemini:": "El modelo que elige tu cuenta de Google",
  "gemini:gemini-2.5-pro": "Razona mejor, contexto enorme",
  "gemini:gemini-2.5-flash": "Rápido y ligero",
};

export const modelKey = (provider: AiProvider, model: string) => `${provider}:${model}`;

/** Catálogo del selector: el modelo por defecto de cada plan arriba, los demás en «Más modelos». */
export function pickerCatalog(providers: ProviderInfo[]) {
  const pickerProviders: PickerProvider[] = providers.map((p) => ({ id: p.id, name: p.label, mark: MARKS[p.id] }));
  const models: PickerModel[] = providers.flatMap((p) =>
    p.models.map((m) => {
      const id = modelKey(p.id, m.id);
      const note = NOTES[id] ?? `${p.label} ${m.label}`;
      return {
        id,
        name: m.id ? `${p.label} ${m.label}` : p.label,
        provider: p.id,
        tag: p.connected ? undefined : "Sin conectar",
        blurb: p.connected ? note : "Conéctalo en IA › Conexiones",
        description: note,
        capabilities: [],
        context: CONTEXT[p.id],
        maxOutput: 0,
        price: { input: 0, output: 0 },
        released: "",
      };
    }),
  );
  const featured = providers.map((p) => modelKey(p.id, ""));
  return { providers: pickerProviders, models, featured };
}

export function ModelChoice({ providers, provider, model, onChange }: { providers: ProviderInfo[]; provider: AiProvider; model: string; onChange: (provider: AiProvider, model: string) => void }) {
  const catalog = pickerCatalog(providers);
  return (
    <ModelPicker
      models={catalog.models}
      providers={catalog.providers}
      featured={catalog.featured}
      value={modelKey(provider, model)}
      showSummary={false}
      onValueChange={(id) => {
        const i = id.indexOf(":");
        onChange(id.slice(0, i) as AiProvider, id.slice(i + 1));
      }}
    />
  );
}
