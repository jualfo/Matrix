import { NextResponse } from "next/server";
import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { apiCaller, needsWrite } from "@/lib/dev/api-auth";
import { newId } from "@/lib/crypto";
import { positionBetween } from "@/lib/utils";
import { recordActivity } from "@/lib/activity";
import { TASK_PRIORITIES, TASK_STATUSES } from "@/db/schema";

export async function GET(req: Request) {
  const c = await apiCaller(req);
  if (c instanceof NextResponse) return c;
  const u = new URL(req.url);
  const conds: SQL[] = [];
  const slug = u.searchParams.get("proyecto");
  const estado = u.searchParams.get("estado");
  if (slug) conds.push(eq(schema.projects.slug, slug));
  if (c.projectId) conds.push(eq(schema.projects.id, c.projectId));
  if (estado && (TASK_STATUSES as readonly string[]).includes(estado)) conds.push(eq(schema.tasks.status, estado as (typeof TASK_STATUSES)[number]));
  else conds.push(sql`${schema.tasks.status} <> 'done'`);
  const rows = await db()
    .select({ t: schema.tasks, key: schema.projects.key, slug: schema.projects.slug, project: schema.projects.name })
    .from(schema.tasks)
    .innerJoin(schema.projects, eq(schema.tasks.projectId, schema.projects.id))
    .where(and(...conds))
    .orderBy(asc(schema.tasks.dueDate), desc(schema.tasks.createdAt))
    .limit(200);
  return NextResponse.json(rows.map(({ t, key, slug, project }) => ({ key: `${key}-${t.number}`, project, projectSlug: slug, title: t.title, status: t.status, priority: t.priority, dueDate: t.dueDate })));
}

const createInput = z.object({
  proyecto: z.string().min(1),
  titulo: z.string().trim().min(1).max(200),
  descripcion: z.string().max(8000).optional(),
  prioridad: z.enum(TASK_PRIORITIES).default("medium"),
  vence: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

/** Crea una tarea: { proyecto: "slug", titulo, descripcion?, prioridad?, vence? } */
export async function POST(req: Request) {
  const c = await apiCaller(req);
  if (c instanceof NextResponse) return c;
  const deny = needsWrite(c);
  if (deny) return deny;
  const parsed = createInput.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Datos no válidos", detalles: parsed.error.issues }, { status: 400 });
  const input = parsed.data;
  const d = db();
  const [p] = await d.select().from(schema.projects).where(eq(schema.projects.slug, input.proyecto)).limit(1);
  if (!p || (c.projectId && c.projectId !== p.id)) return NextResponse.json({ error: "Proyecto no encontrado" }, { status: 404 });
  await d.update(schema.projects).set({ taskCounter: sql`${schema.projects.taskCounter} + 1` }).where(eq(schema.projects.id, p.id));
  const [{ taskCounter }] = await d.select({ taskCounter: schema.projects.taskCounter }).from(schema.projects).where(eq(schema.projects.id, p.id));
  const [last] = await d
    .select({ position: schema.tasks.position })
    .from(schema.tasks)
    .where(and(eq(schema.tasks.projectId, p.id), eq(schema.tasks.status, "todo")))
    .orderBy(desc(schema.tasks.position))
    .limit(1);
  const id = newId();
  await d.insert(schema.tasks).values({
    id,
    projectId: p.id,
    number: taskCounter,
    title: input.titulo,
    description: input.descripcion ?? null,
    priority: input.prioridad,
    dueDate: input.vence ?? null,
    labels: [],
    position: positionBetween(last?.position ?? null, null),
    createdBy: c.userId,
  });
  await recordActivity({ actorId: c.userId, verb: "task.created", entityType: "task", entityId: id, projectId: p.id, summary: `Creó ${p.key}-${taskCounter}: ${input.titulo} (vía API)` });
  return NextResponse.json({ key: `${p.key}-${taskCounter}`, id }, { status: 201 });
}
