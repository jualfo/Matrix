/**
 * Guion del agente de Instagram. Puro y con tests: decide qué responder, no envía ni guarda nada.
 * Comentario con palabra clave → DM con una pregunta → nombre → WhatsApp → aviso a Julio.
 */
import { createHmac } from "node:crypto";
import { safeEqual } from "@/lib/crypto";

export type Step = "question" | "name" | "whatsapp" | "done" | "human" | "stopped";
export type Keyword = "WEB" | "CRM" | "AUTOMATIZAR";

const HELLO = "¡Hola! Soy el asistente automático de Julio Jiménez.";
export const KEYWORDS: Record<Keyword, { aliases: string[]; opener: string }> = {
  WEB: { aliases: ["web"], opener: `${HELLO} Vi que te interesa una página web. ¿Qué negocio tienes y ya cuentas con una página?` },
  CRM: { aliases: ["crm"], opener: `${HELLO} Vi que te interesa un CRM. ¿Cómo llevas hoy tus clientes y tus ventas?` },
  AUTOMATIZAR: { aliases: ["automatizar", "automatizacion"], opener: `${HELLO} Vi que quieres automatizar tu negocio. ¿Qué tarea repetitiva te quita más tiempo?` },
};

export const TEXTS = {
  askName: "Gracias por contarme. ¿Cuál es tu nombre?",
  askWhatsapp: "Un gusto, {name}. ¿A qué número de WhatsApp te escribe Julio? Si estás fuera de República Dominicana, incluye el código de tu país.",
  retryWhatsapp: "No pude leer ese número. ¿Me lo escribes completo, solo con dígitos? Por ejemplo: 8095550100.",
  done: "Listo, {name}. Julio te escribirá por WhatsApp. ¡Gracias!",
  handoff: "Eso te lo responde mejor Julio. Ya le avisé y te escribe por aquí.",
  stopped: "Entendido, no te escribo más. Si cambias de idea, aquí estamos.",
} as const;

/** Minúsculas, sin acentos ni signos, espacios simples. */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Primera palabra clave escrita como palabra completa («web», no «webinar»). */
export function findKeyword(text: string): Keyword | null {
  for (const w of normalize(text).split(" "))
    for (const [k, v] of Object.entries(KEYWORDS)) if (v.aliases.includes(w)) return k as Keyword;
  return null;
}

/** En un DM solo inicia el guion un mensaje corto: «web», «quiero una web». Uno largo lo lee Julio. */
export function startsFlow(text: string): Keyword | null {
  return normalize(text).split(" ").length <= 6 ? findKeyword(text) : null;
}

const STOP = new Set(["cancelar", "stop", "no gracias", "no me escribas", "no me escriban", "no me interesa", "dejen de escribirme", "deja de escribirme"]);
export const wantsStop = (text: string) => STOP.has(normalize(text));

/** Número con código de país (+1809…), o null si no parece un teléfono. */
export function parseWhatsapp(text: string): string | null {
  const m = text.match(/\+?\d[\d\s().-]{6,}\d/);
  if (!m) return null;
  const intl = m[0].startsWith("+");
  const digits = m[0].replace(/\D/g, "").replace(/^00/, "");
  if (digits.length < 8 || digits.length > 15) return null;
  if (!intl && digits.length < 10) return null;
  return !intl && digits.length === 10 ? `+1${digits}` : `+${digits}`;
}

export function parseName(text: string): string | null {
  const t = text
    .trim()
    .replace(/^(hola,?\s+)?(me llamo|mi nombre es|soy|yo soy)\s+/i, "")
    .replace(/[.!,\s]+$/, "")
    .replace(/\s+/g, " ");
  if (!t || t.length > 60 || /[?¿\d@/]/.test(t) || !/\p{L}{2}/u.test(t) || t.split(" ").length > 6) return null;
  return t;
}

export type FlowState = { step: Step; retries: number; answer: string | null; name: string | null; whatsapp: string | null };
export type FlowResult = { state: FlowState; reply: string | null; notify: "lead" | "human" | null };

const fill = (t: string, name: string | null) => t.replace("{name}", name?.split(" ")[0] ?? "");

/** Siguiente paso tras un mensaje de una persona que ya está en el guion. `text` vacío = foto, audio, etc. */
export function nextStep(s: FlowState, text: string): FlowResult {
  const to = (patch: Partial<FlowState>, reply: string | null, notify: FlowResult["notify"] = null): FlowResult => ({ state: { ...s, retries: 0, ...patch }, reply, notify });
  if (s.step === "stopped") return to({}, null);
  if (text && wantsStop(text)) return to({ step: "stopped" }, TEXTS.stopped);
  if (s.step === "human" || s.step === "done") return to({}, null, "human");
  const clean = text.trim();
  if (!clean) return to({ step: "human" }, TEXTS.handoff, "human");
  if (s.step === "question") return to({ step: "name", answer: clean.slice(0, 2000) }, TEXTS.askName);
  if (s.step === "name") {
    const name = parseName(clean);
    return name ? to({ step: "whatsapp", name }, fill(TEXTS.askWhatsapp, name)) : to({ step: "human" }, TEXTS.handoff, "human");
  }
  const whatsapp = parseWhatsapp(clean);
  if (whatsapp) return to({ step: "done", whatsapp }, fill(TEXTS.done, s.name), "lead");
  if (s.retries >= 1 || clean.includes("?")) return to({ step: "human" }, TEXTS.handoff, "human");
  return to({ retries: s.retries + 1 }, TEXTS.retryWhatsapp);
}

/** Firma X-Hub-Signature-256 de Meta sobre el cuerpo tal como llegó. */
export function validSignature(raw: string | Buffer, header: string | null, appSecret: string): boolean {
  if (!header?.startsWith("sha256=") || !appSecret) return false;
  return safeEqual(header.slice(7), createHmac("sha256", appSecret).update(raw).digest("hex"));
}

export type IgEvent =
  | { type: "comment"; id: string; text: string; fromId: string; username: string | null; at: number }
  | { type: "message"; id: string; text: string; personId: string; echo: boolean; at: number };

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const str = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
/** Meta manda unas fechas en segundos y otras en milisegundos. */
const ms = (v: unknown) => {
  const n = Number(v);
  return !Number.isFinite(n) || n <= 0 ? Date.now() : n < 1e11 ? n * 1000 : n;
};

/** Comentarios y mensajes de la cuenta `igId`; lo demás (reacciones, vistos, otras cuentas) se ignora. */
export function parseWebhook(payload: unknown, igId: string): IgEvent[] {
  const body = obj(payload);
  if (body.object !== "instagram" || !Array.isArray(body.entry)) return [];
  const out: IgEvent[] = [];
  const message = (raw: unknown, fallbackAt: unknown) => {
    const e = obj(raw);
    const m = obj(e.message);
    const id = str(m.mid);
    if (!id || m.is_deleted || m.is_unsupported) return;
    const sender = str(obj(e.sender).id);
    const recipient = str(obj(e.recipient).id);
    const echo = m.is_echo === true || sender === igId;
    const personId = echo ? recipient : sender;
    if (!personId || personId === igId) return;
    out.push({ type: "message", id, text: str(m.text), personId, echo, at: ms(e.timestamp ?? fallbackAt) });
  };
  for (const rawEntry of body.entry) {
    const entry = obj(rawEntry);
    if (str(entry.id) !== igId) continue;
    for (const m of Array.isArray(entry.messaging) ? entry.messaging : []) message(m, entry.time);
    for (const rawChange of Array.isArray(entry.changes) ? entry.changes : []) {
      const c = obj(rawChange);
      const v = obj(c.value);
      if (c.field === "messages") message(v, entry.time);
      if (c.field !== "comments") continue;
      const from = obj(v.from);
      const fromId = str(from.id);
      const id = str(v.id);
      if (!id || !fromId || fromId === igId || from.self_ig_scoped_id) continue;
      out.push({ type: "comment", id, text: str(v.text), fromId, username: str(from.username) || null, at: ms(entry.time) });
    }
  }
  return out;
}
