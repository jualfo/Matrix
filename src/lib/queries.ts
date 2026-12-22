import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { and, asc, count, desc, eq, gt, gte, inArray, isNotNull, lt, ne, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import type { ProjectStatus, TaskStatus } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";

/** Proyecto por slug para las páginas. Comprueba la sesión aquí mismo (no basta con el layout) y el permiso de ver proyectos. */
export const getProjectBySlug = cache(async (slug: string) => {
  const { user } = await requireUser();
  if (!can(user.role, "projects.view")) notFound();
  const [p] = await db().select().from(schema.projects).where(eq(schema.projects.slug, slug)).limit(1);
  if (!p) notFound();
  // La contraseña FTP cifrada nunca sale de aquí (estas filas llegan a componentes de cliente).
  return { ...p, ftpSecret: p.ftpSecret ? "•" : null };
});

export async function listProjects(status?: ProjectStatus) {
  const d = db();
  const where = status ? eq(schema.projects.status, status) : ne(schema.projects.status, "archived");
  const projects = (await d.select().from(schema.projects).where(where).orderBy(desc(schema.projects.updatedAt))).map((p) => ({ ...p, ftpSecret: p.ftpSecret ? "•" : null }));
  if (!projects.length) return [];
  const stats = await d
    .select({
      projectId: schema.tasks.projectId,
      total: count(),
      done: sql<number>`sum(case when ${schema.tasks.status} = 'done' then 1 else 0 end)`,
    })
    .from(schema.tasks)
    .where(inArray(schema.tasks.projectId, projects.map((p) => p.id)))
    .groupBy(schema.tasks.projectId);
  const byId = new Map(stats.map((s) => [s.projectId, { total: Number(s.total), done: Number(s.done ?? 0) }]));
  return projects.map((p) => ({ ...p, stats: byId.get(p.id) ?? { total: 0, done: 0 } }));
}

export async function projectTasks(projectId: string) {
  return db().select().from(schema.tasks).where(eq(schema.tasks.projectId, projectId)).orderBy(asc(schema.tasks.position));
}

export async function projectMilestones(projectId: string) {
  return db()
    .select()
    .from(schema.milestones)
    .where(eq(schema.milestones.projectId, projectId))
    .orderBy(asc(schema.milestones.dueDate), asc(schema.milestones.createdAt));
}

export async function taskCounts(projectId: string) {
  const rows = await db()
    .select({ status: schema.tasks.status, n: count() })
    .from(schema.tasks)
    .where(eq(schema.tasks.projectId, projectId))
    .groupBy(schema.tasks.status);
  const out: Record<TaskStatus, number> = { todo: 0, doing: 0, review: 0, done: 0 };
  for (const r of rows) out[r.status] = Number(r.n);
  return out;
}

export async function activityFeed(opts: { entityType?: string; projectId?: string; limit?: number; before?: number; after?: number }) {
  const conds: SQL[] = [];
  if (opts.entityType) conds.push(eq(schema.activityLog.entityType, opts.entityType));
  if (opts.projectId) conds.push(eq(schema.activityLog.projectId, opts.projectId));
  if (opts.before) conds.push(lt(schema.activityLog.id, opts.before));
  if (opts.after !== undefined) conds.push(gt(schema.activityLog.id, opts.after));
  return db()
    .select({
      activity: schema.activityLog,
      actorName: schema.users.name,
      actorImage: schema.users.image,
    })
    .from(schema.activityLog)
    .leftJoin(schema.users, eq(schema.activityLog.actorId, schema.users.id))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(schema.activityLog.id))
    .limit(opts.limit ?? 50);
}

/** Datos del tablero de inicio. */
export async function dashboardData() {
  const d = db();
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Santo_Domingo" });
  const day = (i: number) => new Date(Date.parse(today) + i * 86400000).toISOString().slice(0, 10);
  const weekAgo = new Date(Date.now() - 7 * 86400000);
  const [[active], [open], [doneWeek], overdue, upcoming, week] = await Promise.all([
    d.select({ n: count() }).from(schema.projects).where(eq(schema.projects.status, "active")),
    d.select({
      n: count(),
      late: sql<number>`count(case when ${schema.tasks.dueDate} < ${today} then 1 end)`.mapWith(Number),
    }).from(schema.tasks).where(ne(schema.tasks.status, "done")),
    d.select({ n: count() }).from(schema.tasks).where(and(isNotNull(schema.tasks.completedAt), gte(schema.tasks.completedAt, weekAgo))),
    d
      .select({ task: schema.tasks, projectSlug: schema.projects.slug, projectKey: schema.projects.key, projectColor: schema.projects.color })
      .from(schema.tasks)
      .innerJoin(schema.projects, eq(schema.tasks.projectId, schema.projects.id))
      .where(and(ne(schema.tasks.status, "done"), isNotNull(schema.tasks.dueDate), lt(schema.tasks.dueDate, today)))
      .orderBy(asc(schema.tasks.dueDate))
      .limit(8),
    d
      .select({ task: schema.tasks, projectSlug: schema.projects.slug, projectKey: schema.projects.key, projectColor: schema.projects.color })
      .from(schema.tasks)
      .innerJoin(schema.projects, eq(schema.tasks.projectId, schema.projects.id))
      .where(and(ne(schema.tasks.status, "done"), gte(schema.tasks.dueDate, today)))
      .orderBy(asc(schema.tasks.dueDate))
      .limit(8),
    d.select({ date: schema.tasks.dueDate, n: count() }).from(schema.tasks)
      .where(and(ne(schema.tasks.status, "done"), gte(schema.tasks.dueDate, today), lt(schema.tasks.dueDate, day(7))))
      .groupBy(schema.tasks.dueDate),
  ]);
  return {
    week: Array.from({ length: 7 }, (_, i) => ({ date: day(i), n: Number(week.find(d => d.date === day(i))?.n ?? 0) })),
    activeProjects: Number(active.n),
    openTasks: Number(open.n),
    overdueTotal: open.late,
    doneThisWeek: Number(doneWeek.n),
    overdue,
    upcoming,
  };
}
