import "server-only";
import { and, eq, lt, isNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Monitor } from "@/db/schema";
import { raiseAlert } from "@/lib/alerts";
import { dnsLookup, httpCheck, sslInfo, tcpCheck, type CheckResult } from "./checks";

/** Fallos seguidos antes de declarar "caído" (evita falsas alarmas). */
const DOWN_AFTER = 2;

export async function runMonitor(m: Monitor): Promise<CheckResult> {
  let r: CheckResult;
  if (m.kind === "http") r = await httpCheck(m.target, { expectStatus: m.expectStatus, keyword: m.keyword });
  else if (m.kind === "tcp") r = await tcpCheck(m.target);
  else {
    const started = performance.now();
    try {
      const info = await sslInfo(m.target.replace(/^https?:\/\//, "").split("/")[0]);
      const ok = info.authorized && info.daysLeft > 7;
      r = { ok, latencyMs: Math.round(performance.now() - started), error: ok ? undefined : info.error || `El certificado vence en ${info.daysLeft} días` };
    } catch (err) {
      r = { ok: false, latencyMs: Math.round(performance.now() - started), error: err instanceof Error ? err.message : "Error" };
    }
  }

  const d = db();
  const failures = r.ok ? 0 : m.consecutiveFailures + 1;
  const status = r.ok ? "up" : failures >= DOWN_AFTER ? "down" : m.status;
  await d.insert(schema.monitorChecks).values({ monitorId: m.id, ok: r.ok, statusCode: r.statusCode ?? null, latencyMs: r.latencyMs, error: r.error ?? null });
  await d
    .update(schema.monitors)
    .set({ status, consecutiveFailures: failures, lastCheckAt: new Date(), lastLatencyMs: r.latencyMs, lastError: r.error ?? null })
    .where(eq(schema.monitors.id, m.id));

  if (status === "down" && m.status !== "down") {
    await raiseAlert({
      severity: "critical",
      title: `${m.name} está caído`,
      body: `${m.target}\n${r.error ?? ""}`,
      href: `/infra/monitores/${m.id}`,
      dedupeKey: `monitor:${m.id}:down`,
      event: "monitor.down",
      notify: true,
    });
  } else if (status === "up" && m.status === "down") {
    await raiseAlert({ severity: "info", title: `${m.name} volvió a funcionar`, body: `${m.target} · ${r.latencyMs} ms`, href: `/infra/monitores/${m.id}`, event: "monitor.up", notify: true });
  }
  return r;
}

/** Monitores que toca revisar según su intervalo. */
export async function runDueMonitors(limit = 30) {
  const due = await db()
    .select()
    .from(schema.monitors)
    .where(
      and(
        eq(schema.monitors.enabled, true),
        or(isNull(schema.monitors.lastCheckAt), lt(schema.monitors.lastCheckAt, sql`DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${schema.monitors.intervalSec} SECOND)`)),
      ),
    )
    .limit(limit);
  const results = await Promise.allSettled(due.map(runMonitor));
  return { checked: due.length, failed: results.filter((r) => r.status === "fulfilled" && !r.value.ok).length };
}

/** Revisa DNS, SSL y vencimiento de cada dominio (una vez al día). */
export async function checkDomain(domainId: string) {
  const d = db();
  const [dom] = await d.select().from(schema.domains).where(eq(schema.domains.id, domainId)).limit(1);
  if (!dom) return;
  const dnsSnapshot = await dnsLookup(dom.name);
  let ssl: Partial<typeof schema.domains.$inferInsert> = {};
  try {
    const info = await sslInfo(dom.name);
    ssl = { sslIssuer: info.issuer, sslExpiresAt: info.validTo, sslError: info.authorized ? null : (info.error ?? "Certificado no válido") };
    if (info.daysLeft <= 14) {
      await raiseAlert({
        severity: info.daysLeft <= 3 ? "critical" : "warning",
        title: `SSL de ${dom.name} vence en ${info.daysLeft} días`,
        href: `/infra/dominios/${dom.id}`,
        dedupeKey: `ssl:${dom.id}`,
        event: "ssl.expiring",
        notify: true,
      });
    }
  } catch (err) {
    ssl = { sslError: err instanceof Error ? err.message.slice(0, 280) : "Error" };
  }
  const prev = dom.dnsSnapshot;
  await d.update(schema.domains).set({ dnsSnapshot, lastCheckAt: new Date(), ...ssl }).where(eq(schema.domains.id, dom.id));

  // Cambios inesperados en A o NS.
  if (prev) {
    for (const k of ["A", "NS"] as const) {
      const before = (prev[k] ?? []).join(",");
      const after = (dnsSnapshot[k] ?? []).join(",");
      if (before && before !== after) {
        await raiseAlert({
          severity: "warning",
          title: `Cambió el registro ${k} de ${dom.name}`,
          body: `Antes: ${before || "—"}\nAhora: ${after || "—"}`,
          href: `/infra/dominios/${dom.id}`,
          dedupeKey: `dns:${dom.id}:${k}:${after}`,
          event: "dns.changed",
          notify: true,
        });
      }
    }
  }
  if (dom.expiresAt) {
    const days = Math.ceil((new Date(dom.expiresAt + "T12:00:00Z").getTime() - Date.now()) / 86400000);
    if (days <= 30)
      await raiseAlert({
        severity: days <= 7 ? "critical" : "warning",
        title: `El dominio ${dom.name} vence en ${days} días`,
        body: dom.registrar ? `Renuévalo en ${dom.registrar}.` : undefined,
        href: `/infra/dominios/${dom.id}`,
        dedupeKey: `domain-exp:${dom.id}`,
        event: "domain.expiring",
        notify: true,
      });
  }
}

export async function checkStaleDomains(limit = 10) {
  const stale = await db()
    .select({ id: schema.domains.id })
    .from(schema.domains)
    .where(or(isNull(schema.domains.lastCheckAt), lt(schema.domains.lastCheckAt, new Date(Date.now() - 20 * 3600 * 1000))))
    .limit(limit);
  for (const s of stale) await checkDomain(s.id).catch((e) => console.error("[domains]", e));
  return stale.length;
}

export async function pruneChecks(days = 90) {
  await db().delete(schema.monitorChecks).where(lt(schema.monitorChecks.createdAt, new Date(Date.now() - days * 86400000)));
}
