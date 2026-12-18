import "server-only";
import { and, eq, isNull, ne } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { googleBusy, googleCalendarAccounts } from "@/lib/calendar";
import { DEFAULT_PLAN, planWeek, type PlanTask } from "@/lib/planner";

export type PlannedBlock = { taskId: string; label: string; title: string; projectName: string; color: string; start: number; end: number; late: boolean };
export type PlanResult = {
  blocks: PlannedBlock[];
  unscheduled: { taskId: string; label: string; title: string; hoursLeft: number }[];
  withoutEstimate: { taskId: string; label: string; title: string; slug: string }[];
  account: string | null;
  error?: string;
};

const planInput = z.object({ days: z.coerce.number().int().min(1).max(10).default(5), workStart: z.coerce.number().min(5).max(12).default(9), workEnd: z.coerce.number().min(13).max(23).default(18), projectId: z.string().optional() });

async function openTasks(projectId?: string) {
  return db()
    .select({ t: schema.tasks, key: schema.projects.key, name: schema.projects.name, color: schema.projects.color, slug: schema.projects.slug })
    .from(schema.tasks)
    .innerJoin(schema.projects, eq(schema.tasks.projectId, schema.projects.id))
    .where(and(ne(schema.tasks.status, "done"), isNull(schema.tasks.scheduledEventId), eq(schema.projects.status, "active"), projectId ? eq(schema.projects.id, projectId) : undefined));
}

export type PlanInput = z.input<typeof planInput>;

/** Propone bloques de trabajo en los huecos libres del calendario del usuario. No escribe nada. */
export async function buildPlan(userId: string, input: PlanInput): Promise<PlanResult> {
  const o = planInput.parse(input);
  const rows = await openTasks(o.projectId);
  // Las tareas con subtareas se planifican por sus subtareas.
  const parents = new Set(rows.map((r) => r.t.parentId).filter(Boolean));
  const usable = rows.filter((r) => !parents.has(r.t.id));
  const [acc] = await googleCalendarAccounts(userId);
  const now = Date.now();
  let busy: { start: number; end: number }[] = [];
  let error: string | undefined;
  if (acc) {
    try {
      busy = await googleBusy(acc.id, new Date(now), new Date(now + (o.days + 4) * 86_400_000));
    } catch (err) {
      error = `No se pudo leer tu calendario (${err instanceof Error ? err.message : "error"}). El plan no tiene en cuenta tus reuniones.`;
    }
  } else error = "No hay un calendario de Google conectado: el plan no tiene en cuenta tus reuniones.";
  const tasks: PlanTask[] = usable.filter((r) => r.t.estimateHours).map((r) => ({ id: r.t.id, title: r.t.title, estimateHours: Number(r.t.estimateHours), dueDate: r.t.dueDate, startDate: r.t.startDate, priority: r.t.priority }));
  const plan = planWeek(tasks, busy, { ...DEFAULT_PLAN, now, days: o.days, workStart: o.workStart, workEnd: o.workEnd });
  const byId = new Map(usable.map((r) => [r.t.id, r]));
  const label = (id: string) => {
    const r = byId.get(id)!;
    return `${r.key}-${r.t.number}`;
  };
  return {
    account: acc?.account ?? null,
    error,
    blocks: plan.blocks.map((b) => ({ ...b, label: label(b.taskId), title: byId.get(b.taskId)!.t.title, projectName: byId.get(b.taskId)!.name, color: byId.get(b.taskId)!.color })),
    unscheduled: plan.unscheduled.map((u) => ({ ...u, label: label(u.taskId), title: byId.get(u.taskId)!.t.title })),
    withoutEstimate: usable.filter((r) => !r.t.estimateHours).slice(0, 30).map((r) => ({ taskId: r.t.id, label: `${r.key}-${r.t.number}`, title: r.t.title, slug: r.slug })),
  };
}

