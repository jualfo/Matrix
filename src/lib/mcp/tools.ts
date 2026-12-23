import "server-only";
import { and, asc, desc, eq, gte, isNull, like, lte, ne, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { PROJECT_STATUSES, TASK_PRIORITIES, TASK_STATUSES } from "@/db/schema";
import { uniqueSlugAndKey } from "@/lib/projects";
import type { ApiCaller } from "@/lib/dev/api-auth";
import { recordActivity } from "@/lib/activity";
import { newId } from "@/lib/crypto";
import { likeText, positionBetween } from "@/lib/utils";
import { buildSummary } from "@/lib/dev/summary";
import { calendarItems, createGoogleEvent, googleCalendarAccounts } from "@/lib/calendar";
import { addDays, localDayStartUtc, todayLocal } from "@/lib/dates";
import { mailAccountsFor, providerFor, sendMail, splitMailId, unifiedList } from "@/lib/mail";
import { round2 } from "@/lib/billing/money";
import { entriesBetween, it1Helper, monthEnd, paymentsBetween } from "@/lib/finance/data";
import { DNS_TYPES, cleanRecord, listRecords, recordKey, replaceSet, type DnsType } from "@/lib/dns/godaddy";
import { pushHistory } from "@/lib/dns/history";
import { findRnc, searchRnc } from "@/lib/dgii/rnc";
import { alexaSay, callService, callServiceResponse, haStates } from "@/lib/ha/client";
import { CRITICAL } from "@/lib/ha/allowed";
import { planQuotas } from "@/lib/ai/quota";
import { getQuotes } from "@/lib/market/data";
import { portfolio, watchlist } from "@/lib/market/portfolio";
import { MARKET_KINDS } from "@/db/schema";
import { sp, type SpPlayback } from "@/lib/spotify";
import { buildPlan } from "@/lib/plan-data";
import { BridgeError, catalog, runAction } from "./actions-bridge";
import { RECORD_TABLES, readRecords } from "./records";

export type ToolCtx = ApiCaller & { userName: string };
type Tool<S extends z.ZodType> = { name: string; title: string; description: string; write?: boolean; input: S; run: (args: z.infer<S>, ctx: ToolCtx) => Promise<unknown> };
const tool = <S extends z.ZodType>(t: Tool<S>) => t;

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha YYYY-MM-DD");
const fail = (msg: string): never => {
  throw new ToolError(msg);
};
export class ToolError extends Error {}

async function projectBySlug(slug: string, ctx: ToolCtx) {
  const [p] = await db().select().from(schema.projects).where(eq(schema.projects.slug, slug)).limit(1);
  if (!p || (ctx.projectId && ctx.projectId !== p.id)) return fail(`No encuentro el proyecto «${slug}». Usa projects_list para ver los slugs.`);
  return { ...p, ftpSecret: null, ftpFingerprint: null };
}

async function taskByKey(key: string, ctx: ToolCtx) {
  const m = /^([A-Za-z0-9]+)-(\d+)$/.exec(key.trim());
  if (!m) return fail("La tarea se identifica como CLAVE-NÚMERO, p. ej. MTX-12.");
  const [row] = await db()
    .select({ t: schema.tasks, p: schema.projects })
    .from(schema.tasks)
    .innerJoin(schema.projects, eq(schema.tasks.projectId, schema.projects.id))
    .where(and(eq(schema.projects.key, m[1].toUpperCase()), eq(schema.tasks.number, Number(m[2]))))
    .limit(1);
  if (!row || (ctx.projectId && ctx.projectId !== row.p.id)) return fail(`No encuentro la tarea ${key}.`);
  return { ...row, p: { ...row.p, ftpSecret: null } };
}

const dt = (d: Date) => d.toLocaleString("es-DO", { timeZone: "America/Santo_Domingo", dateStyle: "medium", timeStyle: "short" });

export const TOOLS = [
  // ─── General ───────────────────────────────────────────────
  tool({
    name: "matrix_summary",
    title: "Resumen del día",
    description: "Resumen de Matrix ahora mismo: proyectos activos, tareas abiertas y vencidas, agenda de hoy, cuentas por cobrar y alertas sin leer. Empieza por aquí.",
    input: z.object({}),
    run: async (_a, ctx) => buildSummary(ctx.userId),
  }),
  tool({
    name: "activity_recent",
    title: "Actividad reciente",
    description: "Últimos eventos registrados en Matrix (quién hizo qué y cuándo). Filtra por proyecto si se indica.",
    input: z.object({ project: z.string().optional().describe("slug del proyecto"), limit: z.number().int().min(1).max(100).default(30) }),
    run: async (a, ctx) => {
      const conds: SQL[] = [];
      if (a.project) conds.push(eq(schema.activityLog.projectId, (await projectBySlug(a.project, ctx)).id));
      else if (ctx.projectId) conds.push(eq(schema.activityLog.projectId, ctx.projectId));
      const rows = await db().select().from(schema.activityLog).where(conds.length ? and(...conds) : undefined).orderBy(desc(schema.activityLog.id)).limit(a.limit);
      return rows.map((r) => ({ at: dt(r.createdAt), verb: r.verb, summary: r.summary }));
    },
  }),
  // ─── Proyectos y tareas ────────────────────────────────────
  tool({
    name: "projects_list",
    title: "Listar proyectos",
    description: "Proyectos con su slug, clave, cliente, estado, fecha límite y conteo de tareas.",
    input: z.object({ status: z.enum(["active", "paused", "done", "archived", "all"]).default("active") }),
    run: async (a, ctx) => {
      const rows = await db()
        .select()
        .from(schema.projects)
        .where(a.status === "all" ? undefined : eq(schema.projects.status, a.status))
        .orderBy(asc(schema.projects.name));
      const counts = await db()
        .select({ projectId: schema.tasks.projectId, status: schema.tasks.status, n: sql<number>`COUNT(*)` })
        .from(schema.tasks)
        .groupBy(schema.tasks.projectId, schema.tasks.status);
      return rows
        .filter((p) => !ctx.projectId || p.id === ctx.projectId)
        .map((p) => ({
          slug: p.slug,
          key: p.key,
          name: p.name,
          client: p.client,
          status: p.status,
          dueDate: p.dueDate,
          domain: p.domain,
          repo: p.repo,
          tasks: Object.fromEntries(counts.filter((c) => c.projectId === p.id).map((c) => [c.status, Number(c.n)])),
        }));
    },
  }),
  tool({
    name: "project_get",
    title: "Ver proyecto",
    description: "Detalle de un proyecto: descripción, hitos, tareas, dominios y servidores.",
    input: z.object({ project: z.string().describe("slug del proyecto") }),
    run: async (a, ctx) => {
      const p = await projectBySlug(a.project, ctx);
      const d = db();
      const [tasks, milestones, domains] = await Promise.all([
        d.select().from(schema.tasks).where(eq(schema.tasks.projectId, p.id)).orderBy(asc(schema.tasks.status), asc(schema.tasks.position)),
        d.select().from(schema.milestones).where(eq(schema.milestones.projectId, p.id)),
        d.select({ name: schema.domains.name, sslExpiresAt: schema.domains.sslExpiresAt }).from(schema.domains).where(eq(schema.domains.projectId, p.id)),
      ]);
      return {
        slug: p.slug,
        key: p.key,
        name: p.name,
        client: p.client,
        status: p.status,
        description: p.description,
        dueDate: p.dueDate,
        repo: p.repo,
        domains,
        milestones: milestones.map((m) => ({ name: m.name, dueDate: m.dueDate, done: m.done })),
        tasks: tasks.map((t) => ({ key: `${p.key}-${t.number}`, title: t.title, status: t.status, priority: t.priority, dueDate: t.dueDate, labels: t.labels })),
      };
    },
  }),
  tool({
    name: "project_create",
    title: "Crear proyecto",
    description:
      "Crea un proyecto (slug y clave se generan del nombre). El cliente de facturación se vincula por RNC; también sirve para registrar proyectos ya terminados con status «done».",
    write: true,
    input: z.object({
      name: z.string().trim().min(2).max(120),
      client: z.string().trim().max(120).optional().describe("nombre del cliente; si se omite y hay clientRnc, se usa el de facturación"),
      clientRnc: z.string().trim().regex(/^\d{9}(\d{2})?$/, "RNC de 9 dígitos o cédula de 11").optional(),
      description: z.string().max(4000).optional(),
      status: z.enum(PROJECT_STATUSES).default("active"),
      dueDate: ymd.optional(),
      color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      repo: z.string().trim().max(160).optional(),
      domain: z.string().trim().max(160).optional(),
      server: z.string().trim().max(120).optional(),
    }),
    run: async (a, ctx) => {
      if (ctx.projectId) return fail("Esta clave de API está limitada a un proyecto; no puede crear otros.");
      const d = db();
      let clientId: string | null = null;
      let client = a.client ?? null;
      if (a.clientRnc) {
        const [c] = await d.select({ id: schema.clients.id, name: schema.clients.name }).from(schema.clients).where(eq(schema.clients.rnc, a.clientRnc)).limit(1);
        if (!c) return fail(`No hay ningún cliente con RNC ${a.clientRnc}. Usa clients_search.`);
        clientId = c.id;
        client ??= c.name;
      }
      const { slug, key } = await uniqueSlugAndKey(a.name);
      const id = newId();
      await d.insert(schema.projects).values({
        id,
        slug,
        key,
        name: a.name,
        client,
        clientId,
        description: a.description ?? null,
        status: a.status,
        dueDate: a.dueDate ?? null,
        ...(a.color ? { color: a.color } : {}),
        repo: a.repo ?? null,
        domain: a.domain ?? null,
        server: a.server ?? null,
        createdBy: ctx.userId,
      });
      await recordActivity({ actorId: ctx.userId, verb: "project.created", entityType: "project", entityId: id, projectId: id, summary: `Creó el proyecto ${a.name} (vía Claude)` });
      return { slug, key };
    },
  }),
  tool({
    name: "project_update",
    title: "Actualizar proyecto",
    description: "Cambia el estado, nombre, descripción, fecha límite, dominio o repositorio de un proyecto.",
    write: true,
    input: z.object({
      project: z.string().describe("slug del proyecto"),
      name: z.string().trim().min(2).max(120).optional(),
      description: z.string().max(4000).optional(),
      status: z.enum(PROJECT_STATUSES).optional(),
      dueDate: ymd.nullable().optional(),
      repo: z.string().trim().max(160).nullable().optional(),
      domain: z.string().trim().max(160).nullable().optional(),
    }),
    run: async (a, ctx) => {
      const p = await projectBySlug(a.project, ctx);
      const patch: Partial<typeof schema.projects.$inferInsert> = {};
      if (a.name) patch.name = a.name;
      if (a.description !== undefined) patch.description = a.description;
      if (a.status) patch.status = a.status;
      if (a.dueDate !== undefined) patch.dueDate = a.dueDate;
      if (a.repo !== undefined) patch.repo = a.repo;
      if (a.domain !== undefined) patch.domain = a.domain;
      if (!Object.keys(patch).length) return fail("No indicaste ningún cambio.");
      await db().update(schema.projects).set(patch).where(eq(schema.projects.id, p.id));
      await recordActivity({ actorId: ctx.userId, verb: "project.updated", entityType: "project", entityId: p.id, projectId: p.id, summary: `Actualizó el proyecto ${patch.name ?? p.name} (${Object.keys(patch).join(", ")}) vía Claude` });
      return { slug: p.slug, updated: Object.keys(patch) };
    },
  }),
  tool({
    name: "tasks_list",
    title: "Listar tareas",
    description: "Tareas filtradas por proyecto, estado o texto. Por defecto, las abiertas de todos los proyectos ordenadas por fecha.",
    input: z.object({
      project: z.string().optional(),
      status: z.enum([...TASK_STATUSES, "open", "all"]).default("open"),
      query: z.string().optional(),
      overdue: z.boolean().optional(),
      limit: z.number().int().min(1).max(200).default(50),
    }),
    run: async (a, ctx) => {
      const conds: SQL[] = [];
      if (a.project) conds.push(eq(schema.tasks.projectId, (await projectBySlug(a.project, ctx)).id));
      else if (ctx.projectId) conds.push(eq(schema.tasks.projectId, ctx.projectId));
      if (a.status === "open") conds.push(ne(schema.tasks.status, "done"));
      else if (a.status !== "all") conds.push(eq(schema.tasks.status, a.status));
      if (a.query) conds.push(like(schema.tasks.title, `%${likeText(a.query)}%`));
      if (a.overdue) conds.push(lte(schema.tasks.dueDate, addDays(todayLocal(), -1)));
      const rows = await db()
        .select({ t: schema.tasks, key: schema.projects.key, project: schema.projects.name })
        .from(schema.tasks)
        .innerJoin(schema.projects, eq(schema.tasks.projectId, schema.projects.id))
        .where(and(...conds))
        .orderBy(sql`${schema.tasks.dueDate} IS NULL`, asc(schema.tasks.dueDate))
        .limit(a.limit);
      return rows.map(({ t, key, project }) => ({ key: `${key}-${t.number}`, project, title: t.title, status: t.status, priority: t.priority, startDate: t.startDate, dueDate: t.dueDate, estimateHours: t.estimateHours, subtaskOf: t.parentId ? true : undefined }));
    },
  }),
  tool({
    name: "task_create",
    title: "Crear tarea",
    description: "Crea una tarea en un proyecto.",
    write: true,
    input: z.object({
      project: z.string().describe("slug del proyecto"),
      title: z.string().min(1).max(200),
      description: z.string().max(8000).optional(),
      priority: z.enum(TASK_PRIORITIES).default("medium"),
      dueDate: ymd.optional(),
      status: z.enum(TASK_STATUSES).default("todo"),
      completedOn: ymd.optional().describe("solo con status «done»: día en que se terminó (para registrar trabajo pasado); por defecto, ahora"),
    }),
    run: async (a, ctx) => {
      if (a.completedOn && a.status !== "done") return fail("completedOn solo se usa con status «done».");
      const p = await projectBySlug(a.project, ctx);
      const d = db();
      await d.update(schema.projects).set({ taskCounter: sql`${schema.projects.taskCounter} + 1` }).where(eq(schema.projects.id, p.id));
      const [{ taskCounter }] = await d.select({ taskCounter: schema.projects.taskCounter }).from(schema.projects).where(eq(schema.projects.id, p.id));
      const [last] = await d
        .select({ position: schema.tasks.position })
        .from(schema.tasks)
        .where(and(eq(schema.tasks.projectId, p.id), eq(schema.tasks.status, a.status)))
        .orderBy(desc(schema.tasks.position))
        .limit(1);
      const id = newId();
      await d.insert(schema.tasks).values({
        id,
        projectId: p.id,
        number: taskCounter,
        title: a.title,
        description: a.description ?? null,
        priority: a.priority,
        status: a.status,
        dueDate: a.dueDate ?? null,
        labels: [],
        position: positionBetween(last?.position ?? null, null),
        completedAt: a.status === "done" ? (a.completedOn ? localDayStartUtc(a.completedOn) : new Date()) : null,
        createdBy: ctx.userId,
      });
      await recordActivity({ actorId: ctx.userId, verb: "task.created", entityType: "task", entityId: id, projectId: p.id, summary: `Creó ${p.key}-${taskCounter}: ${a.title} (vía Claude)` });
      return { key: `${p.key}-${taskCounter}` };
    },
  }),
  tool({
    name: "task_update",
    title: "Actualizar tarea",
    description: "Cambia el estado, título, prioridad, fecha o descripción de una tarea (p. ej. marcarla como hecha).",
    write: true,
    input: z.object({
      task: z.string().describe("clave, p. ej. MTX-12"),
      status: z.enum(TASK_STATUSES).optional(),
      title: z.string().min(1).max(200).optional(),
      priority: z.enum(TASK_PRIORITIES).optional(),
      dueDate: ymd.nullable().optional(),
      startDate: ymd.nullable().optional(),
      estimateHours: z.number().min(0).max(999).nullable().optional().describe("horas estimadas"),
      description: z.string().max(8000).optional(),
    }),
    run: async (a, ctx) => {
      const { t, p } = await taskByKey(a.task, ctx);
      const patch: Partial<typeof schema.tasks.$inferInsert> = {};
      if (a.status) patch.status = a.status;
      if (a.title) patch.title = a.title;
      if (a.priority) patch.priority = a.priority;
      if (a.dueDate !== undefined) patch.dueDate = a.dueDate;
      if (a.startDate !== undefined) patch.startDate = a.startDate;
      if (a.estimateHours !== undefined) patch.estimateHours = a.estimateHours || null;
      if (a.description !== undefined) patch.description = a.description;
      if (a.status === "done") patch.completedAt = new Date();
      if (!Object.keys(patch).length) return fail("No indicaste ningún cambio.");
      await db().update(schema.tasks).set(patch).where(eq(schema.tasks.id, t.id));
      await recordActivity({ actorId: ctx.userId, verb: "task.updated", entityType: "task", entityId: t.id, projectId: p.id, summary: `Actualizó ${p.key}-${t.number} (${Object.keys(patch).join(", ")}) vía Claude` });
      return { key: `${p.key}-${t.number}`, updated: Object.keys(patch) };
    },
  }),
  tool({
    name: "subtasks_create",
    title: "Crear subtareas",
    description: "Divide una tarea en subtareas (p. ej. tras proponer un desglose y que el usuario lo apruebe). La estimación del padre pasa a ser la suma.",
    write: true,
    input: z.object({
      task: z.string().describe("clave de la tarea padre, p. ej. MTX-12"),
      items: z.array(z.object({ title: z.string().min(1).max(200), estimateHours: z.number().min(0).max(200).optional(), description: z.string().max(2000).optional() })).min(1).max(20),
    }),
    run: async (a, ctx) => {
      const { t, p } = await taskByKey(a.task, ctx);
      const d = db();
      await d.update(schema.projects).set({ taskCounter: sql`${schema.projects.taskCounter} + ${a.items.length}` }).where(eq(schema.projects.id, p.id));
      const [{ taskCounter }] = await d.select({ taskCounter: schema.projects.taskCounter }).from(schema.projects).where(eq(schema.projects.id, p.id));
      const [last] = await d.select({ position: schema.tasks.position }).from(schema.tasks).where(and(eq(schema.tasks.projectId, p.id), eq(schema.tasks.status, "todo"))).orderBy(desc(schema.tasks.position)).limit(1);
      let pos = last?.position ?? null;
      const first = taskCounter - a.items.length + 1;
      await d.insert(schema.tasks).values(
        a.items.map((it, i) => {
          pos = positionBetween(pos, null);
          return { id: newId(), projectId: p.id, parentId: t.id, number: first + i, title: it.title, description: it.description ?? null, status: "todo" as const, priority: t.priority, position: pos, startDate: t.startDate, dueDate: t.dueDate, estimateHours: it.estimateHours || null, labels: t.labels, createdBy: ctx.userId };
        }),
      );
      const [{ total }] = await d.select({ total: sql<number>`coalesce(sum(${schema.tasks.estimateHours}), 0)` }).from(schema.tasks).where(eq(schema.tasks.parentId, t.id));
      await d.update(schema.tasks).set({ estimateHours: Number(total) || null }).where(eq(schema.tasks.id, t.id));
      await recordActivity({ actorId: ctx.userId, verb: "task.created", entityType: "task", entityId: t.id, projectId: p.id, summary: `Desglosó ${p.key}-${t.number} en ${a.items.length} subtareas vía Claude` });
      return { parent: `${p.key}-${t.number}`, created: a.items.map((it, i) => ({ key: `${p.key}-${first + i}`, title: it.title })) };
    },
  }),
  tool({
    name: "plan_week",
    title: "Planificar la semana",
    description: "Propone bloques de trabajo para las tareas abiertas con horas estimadas en los huecos libres del Google Calendar (no reserva nada; para reservar, el usuario usa Calendario › Planificar mi semana o calendar_create_event).",
    input: z.object({ days: z.number().int().min(1).max(10).default(5), workStart: z.number().min(5).max(12).default(9), workEnd: z.number().min(13).max(23).default(18), project: z.string().optional() }),
    run: async (a, ctx) => {
      const projectId = a.project ? (await projectBySlug(a.project, ctx)).id : (ctx.projectId ?? undefined);
      const r = await buildPlan(ctx.userId, { days: a.days, workStart: a.workStart, workEnd: a.workEnd, projectId });
      return {
        calendar: r.account,
        note: r.error,
        blocks: r.blocks.map((b) => ({ task: b.label, title: b.title, project: b.projectName, start: dt(new Date(b.start)), end: dt(new Date(b.end)), afterDueDate: b.late || undefined })),
        doesNotFit: r.unscheduled.map((u) => ({ task: u.label, title: u.title, hoursLeft: u.hoursLeft })),
        withoutEstimate: r.withoutEstimate.map((w) => ({ task: w.label, title: w.title })),
      };
    },
  }),
  // ─── Calendario ────────────────────────────────────────────
  tool({
    name: "calendar_list",
    title: "Agenda",
    description: "Eventos de Google Calendar y de Matrix, y tareas con fecha, entre dos días (hora de Santo Domingo).",
    input: z.object({ from: ymd.optional(), days: z.number().int().min(1).max(62).default(7) }),
    run: async (a, ctx) => {
      const from = a.from ?? todayLocal();
      const { items, errors } = await calendarItems(ctx.userId, localDayStartUtc(from), localDayStartUtc(addDays(from, a.days)));
      return { items: items.map((i) => ({ title: i.title, start: i.start, end: i.end, allDay: i.allDay, source: i.source, location: i.location ?? null })), errors };
    },
  }),
  tool({
    name: "calendar_create_event",
    title: "Crear evento",
    description: "Crea un evento en tu Google Calendar (si está conectado) o en el calendario de Matrix. Horas en hora de Santo Domingo.",
    write: true,
    input: z.object({
      title: z.string().min(1).max(200),
      day: ymd,
      start: z.string().regex(/^\d{2}:\d{2}$/).optional().describe("HH:MM; sin hora = todo el día"),
      end: z.string().regex(/^\d{2}:\d{2}$/).optional(),
      location: z.string().max(255).optional(),
      notes: z.string().max(4000).optional(),
      attendees: z.array(z.string().email()).max(20).optional(),
      target: z.enum(["google", "matrix"]).default("google"),
    }),
    run: async (a, ctx) => {
      const allDay = !a.start;
      const startsAt = new Date(`${a.day}T${a.start ?? "00:00"}:00-04:00`);
      let endsAt = allDay ? new Date(`${a.day}T23:59:00-04:00`) : new Date(`${a.day}T${a.end ?? a.start}:00-04:00`);
      if (endsAt <= startsAt) endsAt = new Date(startsAt.getTime() + 3600_000);
      const cals = a.target === "google" ? await googleCalendarAccounts(ctx.userId) : [];
      if (cals[0]) {
        const id = await createGoogleEvent(cals[0].id, { title: a.title, start: allDay ? a.day : startsAt.toISOString(), end: allDay ? addDays(a.day, 1) : endsAt.toISOString(), allDay, location: a.location, description: a.notes, attendees: a.attendees });
        await recordActivity({ actorId: ctx.userId, verb: "event.created", entityType: "event", entityId: id, summary: `Creó «${a.title}» en Google Calendar (vía Claude)` });
        return { calendar: cals[0].account, id, when: dt(startsAt) };
      }
      const id = newId();
      await db().insert(schema.events).values({ id, ownerId: ctx.userId, title: a.title, startsAt, endsAt, allDay, location: a.location ?? null, notes: a.notes ?? null });
      await recordActivity({ actorId: ctx.userId, verb: "event.created", entityType: "event", entityId: id, summary: `Creó «${a.title}» (vía Claude)` });
      return { calendar: "Matrix", id, when: dt(startsAt) };
    },
  }),
  // ─── Correo ────────────────────────────────────────────────
  tool({
    name: "mail_search",
    title: "Buscar correo",
    description: "Busca en todas tus cuentas de correo. 'query' acepta la sintaxis de Gmail (from:, subject:, is:unread, newer_than:2d…).",
    input: z.object({
      query: z.string().optional(),
      folder: z.enum(["inbox", "starred", "important", "sent", "drafts", "all", "spam", "trash"]).default("inbox"),
      unreadOnly: z.boolean().default(false),
      limit: z.number().int().min(1).max(50).default(15),
    }),
    run: async (a, ctx) => {
      const accounts = await mailAccountsFor(ctx.userId);
      const page = await unifiedList(accounts, { folder: a.folder, query: a.query, unreadOnly: a.unreadOnly, limit: a.limit });
      return {
        messages: page.messages.map((m) => ({ id: m.id, from: m.from.name ? `${m.from.name} <${m.from.address}>` : m.from.address, subject: m.subject, snippet: m.snippet, date: m.date, unread: m.unread, category: m.category })),
        errors: page.errors,
      };
    },
  }),
  tool({
    name: "mail_read",
    title: "Leer correo",
    description: "Lee un correo completo por su id (de mail_search).",
    input: z.object({ id: z.string() }),
    run: async (a, ctx) => {
      const { accountId, providerId } = splitMailId(a.id);
      const acc = (await mailAccountsFor(ctx.userId)).find((x) => x.id === accountId) ?? fail("Correo no encontrado");
      const p = providerFor(acc);
      try {
        const m = await p.get(providerId);
        return { from: m.from, to: m.to, cc: m.cc, subject: m.subject, date: m.date, text: (m.text ?? "").slice(0, 20000), attachments: m.attachments?.map((x) => x.filename) };
      } finally {
        await p.close?.();
      }
    },
  }),
  tool({
    name: "mail_send",
    title: "Enviar correo",
    description: "Envía un correo desde tu cuenta predeterminada (o la indicada). Confirma siempre con el usuario destinatario y texto antes de llamar a esta herramienta.",
    write: true,
    input: z.object({ to: z.string().min(3), subject: z.string().min(1).max(300), text: z.string().min(1).max(50000), cc: z.string().optional(), accountEmail: z.string().email().optional() }),
    run: async (a, ctx) => {
      const accounts = await mailAccountsFor(ctx.userId);
      const acc = a.accountEmail ? (accounts.find((x) => x.email === a.accountEmail) ?? fail(`No tienes conectada ${a.accountEmail}`)) : undefined;
      const used = await sendMail(ctx.userId, { to: a.to, cc: a.cc, subject: a.subject, text: a.text }, acc?.id);
      await recordActivity({ actorId: ctx.userId, verb: "mail.sent", entityType: "mail", summary: `Envió «${a.subject}» a ${a.to} (vía Claude)` });
      return { sentFrom: used.email };
    },
  }),
  tool({
    name: "mail_demo",
    title: "Correos de muestra",
    description: "Envía un ejemplo de cada correo automático de Matrix (contrato, código OTP, contrato aceptado, factura, cotización, recordatorio, citas, invitación, alerta) con datos ficticios, para revisar el diseño. Confirma el destinatario con el usuario.",
    write: true,
    input: z.object({ to: z.string().email() }),
    run: async (a, ctx) => {
      const { demoEmails } = await import("@/lib/mail/demos");
      const mails = await demoEmails(a.to);
      const sent: string[] = [];
      for (const m of mails) {
        await sendMail(ctx.userId, { to: a.to, subject: m.subject, text: m.text, html: m.html, attachments: m.attachments });
        sent.push(m.subject);
      }
      await recordActivity({ actorId: ctx.userId, verb: "mail.sent", entityType: "mail", summary: `Envió ${sent.length} correos de muestra a ${a.to} (vía Claude)` });
      return { sent };
    },
  }),
  // ─── Facturación y finanzas ────────────────────────────────
  tool({
    name: "invoices_list",
    title: "Facturas",
    description: "Facturas por estado (emitidas pendientes de cobro por defecto), con lo pendiente en cada una.",
    input: z.object({ status: z.enum(["issued", "paid", "draft", "void", "all"]).default("issued"), client: z.string().optional(), limit: z.number().int().min(1).max(200).default(50) }),
    run: async (a) => {
      const conds: SQL[] = [ne(schema.invoices.kind, "quote")];
      if (a.status !== "all") conds.push(eq(schema.invoices.status, a.status));
      if (a.client) conds.push(like(schema.clients.name, `%${likeText(a.client)}%`));
      const rows = await db()
        .select({ i: schema.invoices, client: schema.clients.name })
        .from(schema.invoices)
        .innerJoin(schema.clients, eq(schema.invoices.clientId, schema.clients.id))
        .where(and(...conds))
        .orderBy(desc(schema.invoices.issueDate))
        .limit(a.limit);
      return rows.map(({ i, client }) => ({ number: i.encf ?? i.number, client, issueDate: i.issueDate, dueDate: i.dueDate, currency: i.currency, total: i.total, pending: round2(i.total - i.itbisWithheld - i.isrWithheld - i.amountPaid), status: i.status, ecfStatus: i.ecfStatus }));
    },
  }),
  tool({
    name: "clients_search",
    title: "Clientes",
    description: "Busca clientes de Matrix por nombre o RNC.",
    input: z.object({ query: z.string().optional() }),
    run: async (a) => {
      const rows = await db()
        .select()
        .from(schema.clients)
        .where(a.query ? or(like(schema.clients.name, `%${likeText(a.query)}%`), ...(a.query.replace(/\D/g, "") ? [like(schema.clients.rnc, `${a.query.replace(/\D/g, "")}%`)] : [])) : undefined)
        .orderBy(asc(schema.clients.name))
        .limit(50);
      return rows.map((c) => ({ name: c.name, rnc: c.rnc, email: c.email, phone: c.phone, currency: c.currency, withholds: c.withholds }));
    },
  }),
  tool({
    name: "dgii_rnc_lookup",
    title: "Consultar RNC (DGII)",
    description: "Consulta el padrón de contribuyentes de la DGII por RNC, cédula o nombre: razón social, nombre comercial, actividad, estado y régimen.",
    input: z.object({ query: z.string().min(3) }),
    run: async (a) => {
      const exact = await findRnc(a.query);
      return exact ? [exact] : searchRnc(a.query, 10);
    },
  }),
  tool({
    name: "finance_summary",
    title: "Resumen financiero",
    description: "Ingresos (cobros + manuales), gastos y balance de un mes en pesos, más la estimación de ITBIS del IT-1.",
    input: z.object({ month: z.string().regex(/^\d{4}-\d{2}$/).optional().describe("YYYY-MM; por defecto el actual") }),
    run: async (a) => {
      const ym = a.month ?? todayLocal().slice(0, 7);
      const [pays, entries, it1] = await Promise.all([paymentsBetween(`${ym}-01`, monthEnd(ym)), entriesBetween(`${ym}-01`, monthEnd(ym)), it1Helper(ym)]);
      const income = round2(pays.reduce((n, p) => n + p.dop, 0) + entries.filter((e) => e.kind === "income").reduce((n, e) => n + e.dop, 0));
      const expense = round2(entries.filter((e) => e.kind === "expense").reduce((n, e) => n + e.dop, 0));
      return { month: ym, currency: "DOP", income, expense, balance: round2(income - expense), it1Estimate: it1 };
    },
  }),
  tool({
    name: "finance_add_entry",
    title: "Registrar gasto o ingreso",
    description: "Registra un gasto o ingreso manual. scope=business (negocio, cuenta para impuestos) o personal (la casa: supermercado, luz, ingresos de la pareja…; pon person con quién lo ganó o pagó). Para gastos de negocio con comprobante incluye RNC, NCF e ITBIS para el 606.",
    write: true,
    input: z.object({
      kind: z.enum(["expense", "income"]),
      date: ymd,
      description: z.string().min(1).max(300),
      category: z.string().min(1).max(60).default("Otros"),
      amount: z.number().positive(),
      currency: z.enum(["DOP", "USD"]).default("DOP"),
      exchangeRate: z.number().positive().default(1),
      supplierName: z.string().max(150).optional(),
      supplierRnc: z.string().max(11).optional(),
      ncf: z.string().max(13).optional(),
      itbis: z.number().min(0).default(0),
      scope: z.enum(["business", "personal"]).default("business"),
      person: z.string().max(60).optional(),
    }),
    run: async (a, ctx) => {
      const id = newId();
      if (a.scope === "personal") a.itbis = 0;
      await db().insert(schema.financeEntries).values({ id, ...a, supplierName: a.supplierName ?? null, supplierRnc: a.supplierRnc?.replace(/\D/g, "") || null, ncf: a.ncf?.toUpperCase() ?? null, person: a.person ?? null, exchangeRate: a.currency === "USD" ? a.exchangeRate : 1, createdBy: ctx.userId });
      await recordActivity({ actorId: ctx.userId, verb: a.kind === "income" ? "finance.income" : "finance.expense", entityType: "finance", summary: `Registró ${a.kind === "income" ? "un ingreso" : "un gasto"}: ${a.description} (vía Claude)` });
      return { id };
    },
  }),
  // ─── Infraestructura ───────────────────────────────────────
  tool({
    name: "infra_status",
    title: "Estado de la infraestructura",
    description: "Servidores, dominios (SSL y vencimiento), monitores con su último resultado y alertas sin leer.",
    input: z.object({}),
    run: async () => {
      const d = db();
      const [servers, domains, monitors, alerts] = await Promise.all([
        d.select({ name: schema.servers.name, host: schema.servers.host, os: schema.servers.os }).from(schema.servers),
        d.select({ name: schema.domains.name, expiresAt: schema.domains.expiresAt, sslExpiresAt: schema.domains.sslExpiresAt, sslError: schema.domains.sslError, a: sql<string>`JSON_EXTRACT(${schema.domains.dnsSnapshot}, '$.A[0]')` }).from(schema.domains).orderBy(asc(schema.domains.name)),
        d.select({ name: schema.monitors.name, target: schema.monitors.target, status: schema.monitors.status, latencyMs: schema.monitors.lastLatencyMs, enabled: schema.monitors.enabled }).from(schema.monitors),
        d.select({ severity: schema.alerts.severity, title: schema.alerts.title, at: schema.alerts.createdAt }).from(schema.alerts).where(isNull(schema.alerts.readAt)).orderBy(desc(schema.alerts.id)).limit(20),
      ]);
      return { servers, domains, monitors, alerts };
    },
  }),
  tool({
    name: "dns_list",
    title: "Registros DNS",
    description: "Registros DNS de un dominio en GoDaddy.",
    input: z.object({ domain: z.string().describe("p. ej. juliojimenezdev.com"), type: z.string().optional() }),
    run: async (a) => {
      const rows = await listRecords(a.domain.toLowerCase());
      return rows.filter((r) => !a.type || r.type === a.type.toUpperCase());
    },
  }),
  tool({
    name: "dns_set",
    title: "Crear o cambiar registro DNS",
    description:
      "Crea o reemplaza los registros DNS de un tipo y nombre en GoDaddy (p. ej. A de 'www'). 'values' es la lista completa para ese tipo+nombre. Matrix guarda una copia de la zona antes. Confirma con el usuario antes de cambiar DNS.",
    write: true,
    input: z.object({
      domain: z.string(),
      type: z.enum(DNS_TYPES),
      name: z.string().default("@"),
      values: z.array(z.object({ data: z.string().min(1), ttl: z.number().int().min(600).default(3600), priority: z.number().int().optional() })).max(20),
    }),
    run: async (a, ctx) => {
      const domain = a.domain.toLowerCase();
      const [dom] = await db().select().from(schema.domains).where(eq(schema.domains.name, domain)).limit(1);
      const current = await listRecords(domain);
      if (dom) await pushHistory(dom.id, { at: new Date().toISOString(), by: `${ctx.userName} (Claude)`, action: `Cambió ${a.type} ${a.name}`, records: current });
      await replaceSet(domain, a.type as DnsType, a.name, a.values.map((v) => cleanRecord({ type: a.type, name: a.name, ...v })));
      await recordActivity({ actorId: ctx.userId, verb: "dns.record_saved", entityType: "project", entityId: dom?.id, summary: `DNS ${domain}: ${a.type} ${a.name} → ${a.values.map((v) => v.data).join(", ") || "(borrado)"} (vía Claude)` });
      return { before: current.filter((r) => r.type === a.type && r.name === a.name).map(recordKey), after: a.values.map((v) => v.data) };
    },
  }),
  tool({
    name: "alerts_mark_read",
    title: "Marcar alertas leídas",
    description: "Marca como leídas todas las alertas sin leer.",
    write: true,
    input: z.object({}),
    run: async () => {
      const r = await db().update(schema.alerts).set({ readAt: new Date() }).where(isNull(schema.alerts.readAt));
      return { ok: true, affected: (r as unknown as [{ affectedRows?: number }])[0]?.affectedRows ?? null };
    },
  }),
  // ─── Reservas ──────────────────────────────────────────────
  tool({
    name: "bookings_list",
    title: "Citas reservadas",
    description: "Próximas citas reservadas por tus clientes desde tus enlaces de Reservas.",
    input: z.object({ days: z.number().int().min(1).max(90).default(14) }),
    run: async (a) => {
      const now = new Date();
      const rows = await db()
        .select({ b: schema.bookings, t: schema.bookingTypes.name })
        .from(schema.bookings)
        .innerJoin(schema.bookingTypes, eq(schema.bookings.typeId, schema.bookingTypes.id))
        .where(and(gte(schema.bookings.startsAt, now), lte(schema.bookings.startsAt, new Date(now.getTime() + a.days * 86400_000)), eq(schema.bookings.status, "confirmed")))
        .orderBy(asc(schema.bookings.startsAt));
      return rows.map(({ b, t }) => ({ type: t, name: b.name, email: b.email, phone: b.phone, when: dt(b.startsAt), notes: b.notes }));
    },
  }),
  tool({
    name: "ai_plan_usage",
    title: "Uso de los planes de IA",
    description: "Cuánto llevas gastado de tus planes de Claude (sesión de 5 h y semana) y ChatGPT/Codex, y cuándo se reinician.",
    input: z.object({}),
    run: async () => planQuotas(true),
  }),
  // ─── Mercado ───────────────────────────────────────────────
  tool({
    name: "market_quotes",
    title: "Cotizaciones",
    description: "Precios actuales (con unos minutos de retraso). Sin símbolos devuelve la watchlist. kind: stock, etf, crypto (BTC, ETH…), forex (USD/DOP, EUR/USD) o future (ES, NQ, CL, GC; vía su ETF).",
    input: z.object({ symbols: z.array(z.object({ symbol: z.string(), kind: z.enum(MARKET_KINDS) })).max(20).optional() }),
    run: async (a, ctx) => {
      const items = a.symbols?.length ? a.symbols : (await watchlist(ctx.userId)).map((w) => ({ symbol: w.symbol, kind: w.kind, name: w.name }));
      return (await getQuotes(items)).map((q) => ({ symbol: q.symbol, kind: q.kind, name: q.name, price: q.price, changePct: q.changePct, currency: q.currency, via: q.via, error: q.error }));
    },
  }),
  tool({
    name: "portfolio_summary",
    title: "Mi cartera",
    description: "Valor de la cartera manual con precios actuales: total en USD y RD$, ganancia de hoy y total, por posición.",
    input: z.object({}),
    run: async (_a, ctx) => {
      const p = await portfolio(ctx.userId);
      return { total: p.total, usdDop: p.usdDop, allocation: p.allocation, positions: p.rows.map((r) => ({ symbol: r.symbol, kind: r.kind, quantity: r.quantity, avgCost: r.avgCost, price: r.price, valueUsd: r.value, pnlUsd: r.pnl, pnlPct: r.pnlPct, dayUsd: r.dayChange })) };
    },
  }),
  tool({
    name: "market_alert_create",
    title: "Crear alerta de precio",
    description: "Avisa (en las alertas de Matrix, que Claude puede leer) cuando un símbolo suba o baje de un precio. Se revisa cada 5 min y salta una vez.",
    write: true,
    input: z.object({ symbol: z.string().min(1), kind: z.enum(MARKET_KINDS), op: z.enum(["above", "below"]), price: z.number().positive(), note: z.string().max(200).optional() }),
    run: async (a, ctx) => {
      const id = newId();
      await db().insert(schema.marketAlerts).values({ id, userId: ctx.userId, symbol: a.symbol.toUpperCase(), kind: a.kind, op: a.op, price: a.price, note: a.note ?? null });
      return { id, ok: true };
    },
  }),
  // ─── Música (Spotify) ──────────────────────────────────────
  tool({
    name: "music_now_playing",
    title: "Qué suena",
    description: "Lo que suena ahora en Spotify, en qué dispositivo, y los dispositivos disponibles.",
    input: z.object({}),
    run: async (_a, ctx) => {
      const [pb, dv] = await Promise.all([sp<SpPlayback>(ctx.userId, "/me/player"), sp<{ devices: { id: string; name: string; type: string; is_active: boolean }[] }>(ctx.userId, "/me/player/devices")]);
      return {
        playing: pb?.is_playing ?? false,
        track: pb?.item ? { name: pb.item.name, artists: pb.item.artists.map((x) => x.name).join(", "), album: pb.item.album.name } : null,
        device: pb?.device?.name ?? null,
        devices: dv?.devices.map((d) => ({ id: d.id, name: d.name, type: d.type, active: d.is_active })) ?? [],
      };
    },
  }),
  tool({
    name: "music_play",
    title: "Poner música",
    description: "Busca en Spotify y reproduce: una canción, artista, álbum o playlist (type). Sin query, reanuda. Opcional: en qué dispositivo (id de music_now_playing). Requiere Premium.",
    write: true,
    input: z.object({ query: z.string().max(200).optional(), type: z.enum(["track", "artist", "album", "playlist"]).default("track"), deviceId: z.string().optional() }),
    run: async (a, ctx) => {
      const dev = a.deviceId ? `?device_id=${encodeURIComponent(a.deviceId)}` : "";
      if (!a.query) {
        await sp(ctx.userId, `/me/player/play${dev}`, { method: "PUT", body: "{}" });
        return { resumed: true };
      }
      const r = await sp<Record<string, { items: ({ uri: string; name: string } | null)[] }>>(ctx.userId, `/search?q=${encodeURIComponent(a.query)}&type=${a.type}&limit=1&market=from_token`);
      const hit = r?.[`${a.type}s`]?.items?.find(Boolean);
      if (!hit) return fail(`No encontré «${a.query}» en Spotify.`);
      await sp(ctx.userId, `/me/player/play${dev}`, { method: "PUT", body: JSON.stringify(a.type === "track" ? { uris: [hit.uri] } : { context_uri: hit.uri }) });
      return { playing: hit.name };
    },
  }),
  tool({
    name: "music_control",
    title: "Controlar la música",
    description: "pause, next, previous, volume (0-100), shuffle on/off, o pasar la reproducción a otro dispositivo (transfer con deviceId). Requiere Premium.",
    write: true,
    input: z.object({ action: z.enum(["pause", "resume", "next", "previous", "volume", "shuffle_on", "shuffle_off", "transfer"]), volume: z.number().int().min(0).max(100).optional(), deviceId: z.string().optional() }),
    run: async (a, ctx) => {
      const map: Record<string, [string, string, string?]> = {
        pause: ["/me/player/pause", "PUT"],
        resume: ["/me/player/play", "PUT", "{}"],
        next: ["/me/player/next", "POST"],
        previous: ["/me/player/previous", "POST"],
        shuffle_on: ["/me/player/shuffle?state=true", "PUT"],
        shuffle_off: ["/me/player/shuffle?state=false", "PUT"],
        volume: [`/me/player/volume?volume_percent=${a.volume ?? 50}`, "PUT"],
        transfer: ["/me/player", "PUT", JSON.stringify({ device_ids: [a.deviceId], play: true })],
      };
      if (a.action === "transfer" && !a.deviceId) return fail("Indica el deviceId (de music_now_playing).");
      const [path, method, body] = map[a.action];
      await sp(ctx.userId, path, { method, body });
      return { ok: true };
    },
  }),
  // ─── Casa (Home Assistant) ─────────────────────────────────
  tool({
    name: "home_states",
    title: "Estado de la casa",
    description: "Estados de Home Assistant: luces, enchufes, TV, clima, cerraduras, sensores, personas… Filtra por texto o dominio (light, switch, media_player, sensor…).",
    input: z.object({ query: z.string().optional(), domain: z.string().optional(), limit: z.number().int().min(1).max(300).default(80) }),
    run: async (a) => {
      const q = a.query?.toLowerCase();
      const rows = (await haStates()).filter(
        (s) => (!a.domain || s.entity_id.startsWith(`${a.domain}.`)) && (!q || s.entity_id.includes(q) || String(s.attributes.friendly_name ?? "").toLowerCase().includes(q)),
      );
      return rows.slice(0, a.limit).map((s) => ({ entity_id: s.entity_id, name: s.attributes.friendly_name, state: s.state, unit: s.attributes.unit_of_measurement, changed: s.last_changed }));
    },
  }),
  tool({
    name: "home_control",
    title: "Controlar la casa",
    description:
      "Ejecuta cualquier servicio de Home Assistant (light.turn_on, climate.set_temperature, select.select_option, update.install, homeassistant.restart…). entity_id es opcional para servicios sin entidad. " +
      `Los críticos (${[...CRITICAL].join(", ")}) exigen confirmed=true y SOLO tras preguntar al usuario. Con response=true devuelve la respuesta del servicio (todo.get_items, weather.get_forecasts…).`,
    write: true,
    input: z.object({
      domain: z.string().regex(/^[a-z0-9_]+$/),
      service: z.string().regex(/^[a-z0-9_]+$/),
      entity_id: z.union([z.string(), z.array(z.string())]).optional(),
      data: z.record(z.string(), z.unknown()).optional(),
      confirmed: z.boolean().optional(),
      response: z.boolean().optional(),
    }),
    run: async (a, ctx) => {
      const key = `${a.domain}.${a.service}`;
      if (CRITICAL.has(key) && !a.confirmed) return fail(`«${key}» es una acción crítica: confirma con el usuario y repite con confirmed=true.`);
      const data = { ...(a.data ?? {}), ...(a.entity_id ? { entity_id: a.entity_id } : {}) };
      let response: unknown;
      if (a.response) response = (await callServiceResponse(a.domain, a.service, data)).service_response;
      else await callService(a.domain, a.service, data);
      await recordActivity({ actorId: ctx.userId, verb: "ha.service", entityType: "settings", summary: `Casa: ${key} ${a.entity_id ?? ""} (vía Claude)`.slice(0, 250) });
      return { ok: true, response };
    },
  }),
  tool({
    name: "alexa_speak",
    title: "Hablar por Alexa",
    description:
      "Hace que una Alexa diga un mensaje (tts/announce, servicio notify.alexa_media_*) o le da una orden como si se la dijeras (command, con media_player.* del Echo). Se oye en casa: nunca envíes información personal o privada.",
    write: true,
    input: z.object({ target: z.string().describe("notify: alexa_media_<nombre>; command: media_player.<echo>"), message: z.string().min(1).max(500), mode: z.enum(["tts", "announce", "command"]).default("tts") }),
    run: async (a, ctx) => {
      if (a.mode === "command") {
        if (!a.target.startsWith("media_player.")) return fail("Para órdenes usa la entidad media_player del Echo.");
        await callService("media_player", "play_media", { entity_id: a.target, media_content_id: a.message, media_content_type: "custom" });
      } else await alexaSay(a.target.replace(/^notify\./, ""), a.message, a.mode);
      await recordActivity({ actorId: ctx.userId, verb: "ha.alexa", entityType: "settings", summary: `Alexa (vía Claude): ${a.message.slice(0, 120)}` });
      return { ok: true };
    },
  }),
  // ─── Todo el sistema ───────────────────────────────────────
  tool({
    name: "actions_catalog",
    title: "Catálogo de acciones",
    description:
      "Lista todas las acciones de Matrix que se pueden correr con action_run (las mismas que usan los botones y formularios de la web): proyectos, tareas, hitos, facturas y cotizaciones (crear, emitir a la DGII, anular, cobrar, enviar por correo), clientes, finanzas (movimientos, cuentas, transferencias, metas, presupuesto), calendario, correo (enviar, mover, marcar), DNS y dominios, servidores y monitores, Home Assistant (servicios, automatizaciones, escenas, scripts), mercado, música, reservas, equipo, webhooks, archivos de proyectos, planificación y ajustes. Filtra por módulo (billing, finance, projects…) o por palabra. Devuelve id, si es de solo lectura, qué hace y qué argumentos lleva.",
    input: z.object({ filter: z.string().max(60).optional().describe("módulo o palabra, p. ej. «billing», «tarea», «dns»") }),
    run: async (a) => {
      const list = catalog(a.filter);
      return { count: list.length, actions: list, notes: "Corre una con action_run. Los formularios reciben un objeto de campos; las demás, sus argumentos en orden (lista) u objeto por nombre. Para los ids de cosas usa records_list." };
    },
  }),
  tool({
    name: "action_run",
    title: "Correr una acción de Matrix",
    description:
      "Ejecuta cualquier acción del catálogo (actions_catalog) como Julio, con sus mismos permisos y validaciones. Antes de borrar, anular, emitir a la DGII, enviar correos, cambiar DNS, invitar o quitar personas, o tocar la casa, confirma con el usuario. La bóveda, las tarjetas, el 2FA y las contraseñas no están disponibles por aquí.",
    write: true,
    input: z.object({ action: z.string().describe("id del catálogo, p. ej. «billing.issueInvoice»"), args: z.unknown().optional().describe("campos del formulario (objeto) o argumentos (lista u objeto por nombre)") }),
    run: async (a, ctx) => {
      try {
        return await runAction(a.action, a.args, ctx);
      } catch (e) {
        if (e instanceof BridgeError) return fail(e.message);
        throw e;
      }
    },
  }),
  tool({
    name: "records_list",
    title: "Leer registros",
    description:
      "Lee filas de cualquier tabla de Matrix para encontrar ids y datos: projects, tasks, milestones, clients, invoices, invoiceLines, payments, ecfSequences, financeEntries, financeAccounts, financeTransfers, goals, events, servers, domains, monitors, monitorChecks, alerts, bookingTypes, bookings, files, marketWatchlist, marketHoldings, marketAlerts, activityLog, aiConversations, aiPrompts, webhooks, webhookDeliveries, hookBins, apiLibrary, envVariables, projectMembers, invitations, mailAccounts, terminalCommands, users, legalTemplates, legalDocuments, legalEvents. Los secretos (contraseñas, tokens, valores de variables, certificados) salen ocultos.",
    input: z.object({
      table: z.enum(RECORD_TABLES),
      where: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional().describe("igualdades por columna, p. ej. { status: 'sent' }"),
      search: z.string().max(80).optional().describe("texto a buscar en las columnas de texto"),
      limit: z.number().int().min(1).max(200).default(50),
    }),
    run: async (a, ctx) => readRecords(a, ctx),
  }),
] as const;

export type AnyTool = (typeof TOOLS)[number];
