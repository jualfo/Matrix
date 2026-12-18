import "server-only";
import { createHmac } from "node:crypto";
import { and, eq, lte, lt } from "drizzle-orm";
import { db, schema } from "@/db";
import { open } from "@/lib/vault";

type Hook = typeof schema.webhooks.$inferSelect;
let cache: { at: number; hooks: Hook[] } | null = null;

async function activeHooks() {
  if (cache && Date.now() - cache.at < 30_000) return cache.hooks;
  const hooks = await db().select().from(schema.webhooks).where(eq(schema.webhooks.enabled, true));
  cache = { at: Date.now(), hooks };
  return hooks;
}

export function invalidateWebhookCache() {
  cache = null;
}

/** ¿El webhook escucha este evento? Admite "*" y comodines por prefijo ("task.*"). */
export function matches(events: string[], verb: string) {
  return events.some((e) => e === "*" || e === verb || (e.endsWith(".*") && verb.startsWith(e.slice(0, -1))));
}

export function sign(secret: string, body: string) {
  return `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
}

/** Encola y envía (sin bloquear) el evento a los webhooks que lo escuchan. */
export async function emitWebhookEvent(event: { verb: string; entityType: string; entityId?: string | null; projectId?: string | null; summary: string; actorId?: string | null; meta?: unknown }) {
  const hooks = (await activeHooks()).filter((h) => matches(h.events, event.verb) && (!h.projectId || h.projectId === event.projectId));
  if (!hooks.length) return;
  const payload = { event: event.verb, entity: event.entityType, entityId: event.entityId ?? null, projectId: event.projectId ?? null, summary: event.summary, at: new Date().toISOString(), meta: event.meta ?? null };
  for (const h of hooks) {
    const [res] = await db().insert(schema.webhookDeliveries).values({ webhookId: h.id, event: event.verb, payload, nextAttemptAt: new Date() }).$returningId();
    void deliver(res.id).catch(() => {});
  }
}

export async function deliver(deliveryId: number) {
  const d = db();
  const [del] = await d.select().from(schema.webhookDeliveries).where(eq(schema.webhookDeliveries.id, deliveryId)).limit(1);
  if (!del || del.ok) return;
  const [hook] = await d.select().from(schema.webhooks).where(eq(schema.webhooks.id, del.webhookId)).limit(1);
  if (!hook) return;
  const body = JSON.stringify(del.payload);
  const started = performance.now();
  let status: number | null = null;
  let response = "";
  try {
    const res = await fetch(hook.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Matrix-Webhooks/1.0",
        "X-Matrix-Event": del.event,
        "X-Matrix-Delivery": String(del.id),
        "X-Matrix-Signature": sign(open(hook.secret), body),
      },
      body,
      signal: AbortSignal.timeout(10_000),
    });
    status = res.status;
    response = (await res.text()).slice(0, 1000);
  } catch (err) {
    response = err instanceof Error ? err.message : "Error";
  }
  const ok = status !== null && status >= 200 && status < 300;
  const attempts = del.attempts + 1;
  // Reintentos: 1 min, 5 min, 30 min, 2 h; después se deja como fallida.
  const backoff = [60, 300, 1800, 7200][attempts - 1];
  await d
    .update(schema.webhookDeliveries)
    .set({ ok, statusCode: status, response, attempts, durationMs: Math.round(performance.now() - started), nextAttemptAt: ok || !backoff ? null : new Date(Date.now() + backoff * 1000) })
    .where(eq(schema.webhookDeliveries.id, del.id));
  await d
    .update(schema.webhooks)
    .set({ lastDeliveryAt: new Date(), failures: ok ? 0 : hook.failures + 1 })
    .where(eq(schema.webhooks.id, hook.id));
  return ok;
}

/** Cron: reintentos pendientes y limpieza (30 días). */
export async function retryWebhooks() {
  const d = db();
  const due = await d
    .select({ id: schema.webhookDeliveries.id })
    .from(schema.webhookDeliveries)
    .where(and(eq(schema.webhookDeliveries.ok, false), lte(schema.webhookDeliveries.nextAttemptAt, new Date())))
    .limit(20);
  for (const x of due) await deliver(x.id).catch(() => {});
  await d.delete(schema.webhookDeliveries).where(lt(schema.webhookDeliveries.createdAt, new Date(Date.now() - 30 * 86400000)));
  return due.length;
}
