import "server-only";
import { and, eq, gte, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { env } from "@/lib/env";
import { sendMail } from "@/lib/mail";

export type AlertInput = {
  severity: "info" | "warning" | "critical";
  title: string;
  body?: string;
  href?: string;
  /** Si ya hay una alerta sin leer con esta clave en las últimas 24 h, no se repite. */
  dedupeKey?: string;
  /** Además de dejarla en Matrix, avisar por correo y webhook. */
  notify?: boolean;
};

export async function raiseAlert(a: AlertInput) {
  const d = db();
  if (a.dedupeKey) {
    const [dup] = await d
      .select({ id: schema.alerts.id })
      .from(schema.alerts)
      .where(and(eq(schema.alerts.dedupeKey, a.dedupeKey), isNull(schema.alerts.readAt), gte(schema.alerts.createdAt, new Date(Date.now() - 86400000))))
      .limit(1);
    if (dup) return;
  }
  await d.insert(schema.alerts).values({ severity: a.severity, title: a.title.slice(0, 200), body: a.body ?? null, href: a.href ?? null, dedupeKey: a.dedupeKey ?? null });
  if (a.notify) await notify(a).catch((err) => console.error("[alerts] aviso no enviado", err));
}

async function notify(a: AlertInput) {
  const e = env();
  const link = a.href ? `${e.APP_URL}${a.href}` : e.APP_URL;
  const icon = a.severity === "critical" ? "🔴" : a.severity === "warning" ? "🟠" : "🔵";
  if (e.ALERT_WEBHOOK_URL) {
    await fetch(e.ALERT_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ severity: a.severity, title: a.title, body: a.body, url: link, text: `${icon} ${a.title}\n${a.body ?? ""}\n${link}` }),
      signal: AbortSignal.timeout(8000),
    }).catch(() => {});
  }
  // Correo al Owner desde su cuenta predeterminada.
  const [owner] = await db().select().from(schema.users).where(eq(schema.users.role, "owner")).limit(1);
  if (!owner) return;
  await sendMail(owner.id, {
    to: e.ALERT_EMAIL ?? owner.email,
    subject: `${icon} Matrix: ${a.title}`,
    text: `${a.title}\n\n${a.body ?? ""}\n\n${link}`,
  }).catch(() => {});
}

export async function unreadAlertCount() {
  const rows = await db().select({ id: schema.alerts.id }).from(schema.alerts).where(isNull(schema.alerts.readAt)).limit(100);
  return rows.length;
}
