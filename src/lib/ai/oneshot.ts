import "server-only";
import { AI_PROVIDERS, type AiProvider } from "@/db/schema";
import { providerStatus, runAi, type AiAttachment } from "./runner";

/** Primera IA conectada (Claude, luego ChatGPT/Codex, luego Gemini). */
export function firstConnected(prefer?: AiProvider): AiProvider | null {
  const order = prefer ? [prefer, ...AI_PROVIDERS.filter((p) => p !== prefer)] : [...AI_PROVIDERS];
  return order.find((p) => providerStatus(p).connected) ?? null;
}

/** Una pregunta y su respuesta completa, con la suscripción del usuario (sin API de pago). */
export async function askAi(prompt: string, system: string, prefer?: AiProvider, attachments?: AiAttachment[]): Promise<{ text: string; provider: AiProvider }> {
  const provider = attachments?.length ? (providerStatus("claude").connected ? "claude" : null) : firstConnected(prefer);
  if (!provider && attachments?.length) throw new Error("Para leer facturas y recibos conecta Claude en IA 360 › Conexiones.");
  if (!provider) throw new Error("No hay ninguna IA conectada. Conéctala en IA 360 › Conexiones.");
  let text = "";
  for await (const ev of runAi(provider!, { prompt, system, attachments })) {
    if (ev.type === "delta") text += ev.text;
    else if (ev.type === "done") text = ev.text || text;
    else if (ev.type === "error") throw new Error(ev.message);
  }
  return { text, provider: provider! };
}

/** Saca el primer bloque JSON de una respuesta (con o sin ```json). */
export function extractJson<T>(text: string): T {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text)?.[1];
  const raw = fenced ?? text.slice(Math.min(...["[", "{"].map((c) => (text.indexOf(c) < 0 ? Infinity : text.indexOf(c)))));
  const end = Math.max(raw.lastIndexOf("]"), raw.lastIndexOf("}"));
  return JSON.parse(raw.slice(0, end + 1)) as T;
}
