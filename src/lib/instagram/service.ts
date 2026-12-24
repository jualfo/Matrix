import "server-only";
import { and, desc, eq, gte } from "drizzle-orm";
import { db, schema } from "@/db";
import type { IgContact } from "@/db/schema";
import { raiseAlert } from "@/lib/alerts";
import { recordActivity } from "@/lib/activity";
import { newId } from "@/lib/crypto";
import { sendMessage } from "./client";
import { isEnabled } from "./config";
import { findKeyword, KEYWORDS, nextStep, startsFlow, wantsStop, type FlowResult, type IgEvent, type Keyword } from "./flow";

const HOUR = 3600_000;
/** Pasos en los que el agente espera una respuesta. */
const WAITING = { question: true, name: true, whatsapp: true } as Record<string, boolean>;

/** Un evento a la vez (Matrix corre en un solo proceso): dos mensajes seguidos no se pisan el paso. */
let queue: Promise<unknown> = Promise.resolve();
export function processEvents(events: IgEvent[]): Promise<void> {
  const run = queue.then(async () => {
    if (!(await isEnabled())) return;
    for (const e of events) {
      try {
        await (e.type === "comment" ? onComment(e) : e.echo ? onEcho(e) : onMessage(e));
      } catch (err) {
        console.error("[instagram]", err instanceof Error ? err.message : err);
      }
    }
  });
  queue = run.catch(() => {});
  return run;
}

/** Guarda lo recibido; false si Meta ya nos había mandado ese mismo aviso. */
async function saveInbound(kind: "comment" | "dm", externalId: string, contactId: string, text: string): Promise<boolean> {
  try {
    await db().insert(schema.igMessages).values({ id: newId(), contactId, direction: "in", kind, text: text.slice(0, 5000) || "[archivo adjunto]", externalId, createdAt: new Date() });
    return true;
  } catch (err) {
    const e = err as { code?: string; cause?: { code?: string } };
    if (e.code === "ER_DUP_ENTRY" || e.cause?.code === "ER_DUP_ENTRY") return false;
    throw err;
  }
}

async function contactById(id: string): Promise<IgContact | undefined> {
  const [c] = await db().select().from(schema.igContacts).where(eq(schema.igContacts.id, id)).limit(1);
  return c;
}

/** Julio (o el agente) ya le escribió hace menos de un día y la conversación la lleva él: el guion no interrumpe. */
async function withJulio(c: IgContact): Promise<boolean> {
  if (c.step !== "human" || c.updatedAt.getTime() < Date.now() - 24 * HOUR) return false;
  const [out] = await db()
    .select({ id: schema.igMessages.id })
    .from(schema.igMessages)
    .where(and(eq(schema.igMessages.contactId, c.id), eq(schema.igMessages.direction, "out")))
    .limit(1);
  return !!out;
}

/** Guarda antes de enviar (así el eco se reconoce) y anota el error si Instagram lo rechaza. */
async function send(to: { id: string } | { comment_id: string }, contactId: string, kind: "comment" | "dm", text: string) {
  const id = newId();
  await db().insert(schema.igMessages).values({ id, contactId, direction: "out", kind, text, createdAt: new Date() });
  try {
    const r = await sendMessage(to, text);
    if (r.messageId) await db().update(schema.igMessages).set({ externalId: r.messageId }).where(eq(schema.igMessages.id, id));
    return r;
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    await db().update(schema.igMessages).set({ error: error.slice(0, 500) }).where(eq(schema.igMessages.id, id));
    await raiseAlert({ severity: "warning", event: "instagram.lead", title: "El agente de Instagram no pudo responder", body: error, href: "/instagram", dedupeKey: "instagram:send" });
    return null;
  }
}

async function start(contactId: string, username: string | null, keyword: Keyword, at: number) {
  const fresh = { keyword, step: "question" as const, retries: 0, answer: null, lastInboundAt: new Date(at), updatedAt: new Date() };
  await db()
    .insert(schema.igContacts)
    .values({ id: contactId, username, ...fresh })
    .onDuplicateKeyUpdate({ set: { ...fresh, ...(username ? { username } : {}) } });
  await recordActivity({ actorId: null, verb: "instagram.started", entityType: "instagram", entityId: contactId.slice(0, 26), summary: `Instagram: ${username ? `@${username}` : "una persona"} escribió ${keyword}` });
}

async function onComment(e: Extract<IgEvent, { type: "comment" }>) {
  const keyword = findKeyword(e.text);
  // Meta permite responder en privado durante 7 días; con margen por si el aviso llega tarde.
  if (!keyword || Date.now() - e.at > 6.5 * 24 * HOUR) return;
  if (!(await saveInbound("comment", e.id, e.fromId, e.text))) return;
  // El id del comentario puede no coincidir con el del chat: si no aparece, se busca por usuario.
  let known = await contactById(e.fromId);
  if (!known && e.username) [known] = await db().select().from(schema.igContacts).where(eq(schema.igContacts.username, e.username)).orderBy(desc(schema.igContacts.updatedAt)).limit(1);
  if (known?.step === "stopped") return;
  // Ya está hablando con el agente (o con Julio) desde hace menos de un día: no se le repite el saludo.
  if (known && known.keyword === keyword && known.updatedAt.getTime() > Date.now() - 24 * HOUR) return;
  if (known && WAITING[known.step] && known.updatedAt.getTime() > Date.now() - HOUR) return;
  if (known && (await withJulio(known))) return;
  const sent = await send({ comment_id: e.id }, e.fromId, "comment", KEYWORDS[keyword].opener);
  if (!sent) return;
  const contactId = sent.recipientId ?? e.fromId;
  // Los DM llegan con el id del destinatario; si difiere del id del comentario, la conversación sigue con ese.
  if (contactId !== e.fromId) await db().update(schema.igMessages).set({ contactId }).where(eq(schema.igMessages.contactId, e.fromId));
  await start(contactId, e.username, keyword, e.at);
}

async function onMessage(e: Extract<IgEvent, { type: "message" }>) {
  if (!(await saveInbound("dm", e.id, e.personId, e.text))) return;
  // Fuera de la ventana de 24 horas de Meta no se responde (aviso atrasado); queda guardado.
  const canReply = Date.now() - e.at < 23 * HOUR;
  const known = await contactById(e.personId);
  const keyword = startsFlow(e.text);

  if (keyword && canReply && !wantsStop(e.text) && (!known || (!WAITING[known.step] && !(await withJulio(known))))) {
    await start(e.personId, null, keyword, e.at);
    await send({ id: e.personId }, e.personId, "dm", KEYWORDS[keyword].opener);
    return;
  }
  if (!known) {
    await db().insert(schema.igContacts).values({ id: e.personId, step: "human", lastInboundAt: new Date(e.at), updatedAt: new Date() });
    await notify({ username: null, keyword: null, name: null, whatsapp: null, answer: null, id: e.personId }, "human", e.text);
    return;
  }
  const r: FlowResult = canReply ? nextStep(known, e.text) : { state: { ...known, step: known.step === "stopped" ? "stopped" : "human" }, reply: null, notify: known.step === "stopped" ? null : "human" };
  await db()
    .update(schema.igContacts)
    .set({ step: r.state.step, retries: r.state.retries, answer: r.state.answer, name: r.state.name, whatsapp: r.state.whatsapp, lastInboundAt: new Date(e.at) })
    .where(eq(schema.igContacts.id, known.id));
  if (r.reply) await send({ id: known.id }, known.id, "dm", r.reply);
  if (r.notify) await notify({ ...known, ...r.state }, r.notify, e.text);
}

/** Mensaje enviado desde la cuenta. Si no lo mandó el agente, lo escribió Julio: el agente se aparta. */
async function onEcho(e: Extract<IgEvent, { type: "message" }>) {
  const d = db();
  const [own] = await d.select({ id: schema.igMessages.id }).from(schema.igMessages).where(eq(schema.igMessages.externalId, e.id)).limit(1);
  if (own) return;
  const [same] = await d
    .select({ id: schema.igMessages.id })
    .from(schema.igMessages)
    .where(and(eq(schema.igMessages.direction, "out"), eq(schema.igMessages.text, e.text), gte(schema.igMessages.createdAt, new Date(Date.now() - HOUR))))
    .limit(1);
  if (same) return;
  const known = await contactById(e.personId);
  if (!known) return;
  await d.insert(schema.igMessages).values({ id: newId(), contactId: known.id, direction: "out", kind: "dm", text: e.text.slice(0, 5000) || "[archivo adjunto]", externalId: e.id, createdAt: new Date() });
  await d.update(schema.igContacts).set({ step: known.step === "stopped" ? "stopped" : "human", retries: 0, updatedAt: new Date() }).where(eq(schema.igContacts.id, known.id));
}

async function notify(c: Pick<IgContact, "id" | "username" | "keyword" | "name" | "whatsapp" | "answer">, kind: "lead" | "human", text: string) {
  const who = c.name ?? (c.username ? `@${c.username}` : "una persona");
  const href = `/instagram?contacto=${encodeURIComponent(c.id)}`;
  if (kind === "lead") {
    await recordActivity({ actorId: null, verb: "instagram.lead", entityType: "instagram", entityId: c.id.slice(0, 26), summary: `Instagram: nuevo contacto ${who} (${c.keyword ?? "sin palabra clave"})` });
    await raiseAlert({
      severity: "info",
      event: "instagram.lead",
      title: `Nuevo contacto de Instagram: ${who}`,
      body: [c.keyword, c.whatsapp && `WhatsApp ${c.whatsapp}`, c.answer].filter(Boolean).join("\n"),
      href,
      dedupeKey: `instagram:lead:${c.id}:${c.whatsapp}`,
    });
    return;
  }
  await raiseAlert({ severity: "info", event: "instagram.lead", title: `${who} espera tu respuesta en Instagram`, body: text.slice(0, 500) || "Envió un archivo.", href, dedupeKey: `instagram:human:${c.id}` });
}
