import "server-only";
import { createHash } from "node:crypto";
import { and, eq, gte, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { env } from "@/lib/env";
import { sendMail } from "@/lib/mail";
import { deliveryFor, normalizeRouting, type AlertEvent, type AlertRouting } from "@/lib/alert-routing";
import { brandedEmail } from "@/lib/mail/branded";

const ROUTING_KEY = { scope: "workspace" as const, ownerId: "workspace", key: "alerts.routing" };

/** Canales elegidos en Ajustes › Notificaciones (o los de fábrica). */
export async function getAlertRouting(): Promise<AlertRouting> {
  const [row] = await db()
    .select()
    .from(schema.settings)
    .where(and(eq(schema.settings.scope, ROUTING_KEY.scope), eq(schema.settings.ownerId, ROUTING_KEY.ownerId), eq(schema.settings.key, ROUTING_KEY.key)))
    .limit(1);
  return normalizeRouting(row?.value);
}

export async function saveAlertRouting(value: AlertRouting) {
  await db().insert(schema.settings).values({ ...ROUTING_KEY, value }).onDuplicateKeyUpdate({ set: { value } });
}

export type AlertInput = {
  severity: "info" | "warning" | "critical";
  title: string;
  body?: string;
  href?: string;
  /** Si ya hay una alerta sin leer con esta clave en las últimas 24 h, no se repite. */
  dedupeKey?: string;
  /** Tipo de evento: decide los canales según Ajustes › Notificaciones. */
  event?: AlertEvent;
  /** Sin `event`: además de dejarla en Matrix, avisar por correo y webhook. */
  notify?: boolean;
};

export async function raiseAlert(a: AlertInput) {
  const d = db();
  const to = deliveryFor(a.event ? await getAlertRouting() : normalizeRouting(null), a.event, a.notify);
  if (!to.inApp && !to.email && !to.webhook) return;
  if (a.dedupeKey) {
    const [dup] = await d
      .select({ id: schema.alerts.id })
      .from(schema.alerts)
      .where(and(eq(schema.alerts.dedupeKey, a.dedupeKey), isNull(schema.alerts.readAt), gte(schema.alerts.createdAt, new Date(Date.now() - 86400000))))
      .limit(1);
    if (dup) return;
    // Sin alerta dentro de Matrix no hay fila que deduplique: se guarda una marca de 24 h.
    if (!to.inApp) {
      const mark = { scope: "workspace" as const, ownerId: "alerts", key: `dedupe.${createHash("sha1").update(a.dedupeKey).digest("hex")}` };
      const [seen] = await d
        .select({ at: schema.settings.value })
        .from(schema.settings)
        .where(and(eq(schema.settings.scope, mark.scope), eq(schema.settings.ownerId, mark.ownerId), eq(schema.settings.key, mark.key)))
        .limit(1);
      if (typeof seen?.at === "string" && Date.parse(seen.at) > Date.now() - 86400000) return;
      const value = new Date().toISOString();
      await d.insert(schema.settings).values({ ...mark, value }).onDuplicateKeyUpdate({ set: { value } });
    }
  }
  if (to.inApp)
    await d.insert(schema.alerts).values({ severity: a.severity, title: a.title.slice(0, 200), body: a.body ?? null, href: a.href ?? null, dedupeKey: a.dedupeKey ?? null });
  if (to.email || to.webhook) await notify(a, to).catch((err) => console.error("[alerts] aviso no enviado", err));
}

async function notify(a: AlertInput, to: { email: boolean; webhook: boolean }) {
  const e = env();
  const link = a.href ? `${e.APP_URL}${a.href}` : e.APP_URL;
  const icon = a.severity === "critical" ? "🔴" : a.severity === "warning" ? "🟠" : "🔵";
  if (to.webhook && e.ALERT_WEBHOOK_URL) {
    await fetch(e.ALERT_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ severity: a.severity, title: a.title, body: a.body, url: link, text: `${icon} ${a.title}\n${a.body ?? ""}\n${link}` }),
      signal: AbortSignal.timeout(8000),
    }).catch(() => {});
  }
  if (!to.email) return;
  // Correo al Owner desde su cuenta predeterminada.
  const [owner] = await db().select().from(schema.users).where(eq(schema.users.role, "owner")).limit(1);
  if (!owner) return;
  await sendMail(owner.id, {
    to: e.ALERT_EMAIL ?? owner.email,
    subject: `${icon} Matrix: ${a.title}`,
    ...(await brandedEmail({
      preheader: a.body ?? a.title,
      eyebrow: a.severity === "critical" ? "Alerta crítica" : a.severity === "warning" ? "Aviso" : "Matrix",
      illustration: "aviso",
      title: a.title,
      blocks: [...(a.body ? [{ kind: "p" as const, text: a.body }] : []), { kind: "button" as const, label: "Abrir en Matrix", href: link }],
    })),
  }).catch(() => {});
}

export async function unreadAlertCount() {
  const rows = await db().select({ id: schema.alerts.id }).from(schema.alerts).where(isNull(schema.alerts.readAt)).limit(100);
  return rows.length;
}
