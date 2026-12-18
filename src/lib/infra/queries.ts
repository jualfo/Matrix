import "server-only";
import { asc, desc, eq, ne } from "drizzle-orm";
import { db, schema } from "@/db";

export async function infraLookups() {
  const d = db();
  const [servers, projects, domains] = await Promise.all([
    d.select({ id: schema.servers.id, name: schema.servers.name, host: schema.servers.host }).from(schema.servers).orderBy(asc(schema.servers.name)),
    d.select({ id: schema.projects.id, name: schema.projects.name }).from(schema.projects).where(ne(schema.projects.status, "archived")).orderBy(asc(schema.projects.name)),
    d
      .select({ id: schema.domains.id, name: schema.domains.name, parentId: schema.domains.parentId, projectId: schema.domains.projectId, serverId: schema.domains.serverId })
      .from(schema.domains)
      .orderBy(asc(schema.domains.name)),
  ]);
  return { servers, projects, domains };
}

export async function monitorHistory(monitorId: string, limit = 60) {
  return db().select().from(schema.monitorChecks).where(eq(schema.monitorChecks.monitorId, monitorId)).orderBy(desc(schema.monitorChecks.id)).limit(limit);
}

export function uptime(checks: { ok: boolean }[]) {
  if (!checks.length) return null;
  return Math.round((checks.filter((c) => c.ok).length / checks.length) * 1000) / 10;
}
