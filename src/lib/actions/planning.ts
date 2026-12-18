"use server";
import { revalidatePath } from "next/cache";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { newId } from "@/lib/crypto";
import { positionBetween } from "@/lib/utils";
import { askAi, extractJson } from "@/lib/ai/oneshot";
import { createGoogleEvent, googleCalendarAccounts } from "@/lib/calendar";
import { buildPlan, type PlanInput, type PlanResult } from "@/lib/plan-data";
import { env } from "@/lib/env";

const day = z
  .string()
  .nullable()
  .transform((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null));

async function projectOf(taskId: string) {
  const [row] = await db()
    .select({ t: schema.tasks, p: schema.projects })
    .from(schema.tasks)
    .innerJoin(schema.projects, eq(schema.tasks.projectId, schema.projects.id))
    .where(eq(schema.tasks.id, taskId))
    .limit(1);
  return row ?? null;
}

/** Cronograma: mover o estirar la barra de una tarea. */
export async function rescheduleTask(input: { id: string; startDate: string | null; dueDate: string | null }) {
  const { user } = await authorize("tasks.edit");
  const p = z.object({ id: z.string(), startDate: day, dueDate: day }).parse(input);
  if (p.startDate && p.dueDate && p.startDate > p.dueDate) return { error: "El inicio no puede ser después de la fecha límite." };
  const row = await projectOf(p.id);
  if (!row) return { error: "La tarea ya no existe." };
  await db().update(schema.tasks).set({ startDate: p.startDate, dueDate: p.dueDate }).where(eq(schema.tasks.id, p.id));
  await recordActivity({
    actorId: user.id,
    verb: "task.updated",
    entityType: "task",
    entityId: p.id,
    projectId: row.p.id,
    summary: `Reprogramó ${row.p.key}-${row.t.number}: ${p.startDate ?? "—"} → ${p.dueDate ?? "—"}`,
  });
  revalidatePath(`/proyectos/${row.p.slug}`, "layout");
  revalidatePath("/proyectos/cronograma");
  return { ok: true };
}

export type Suggestion = { title: string; estimateHours: number; description?: string };

/** Pide a la IA (con la suscripción del usuario) que divida una tarea en subtareas con estimación. */
export async function breakdownTask(taskId: string): Promise<{ items?: Suggestion[]; provider?: string; error?: string }> {
  await authorize("tasks.edit");
  const row = await projectOf(taskId);
  if (!row) return { error: "La tarea ya no existe." };
  const existing = await db().select({ title: schema.tasks.title }).from(schema.tasks).where(eq(schema.tasks.parentId, taskId));
  const system =
    "Eres un jefe de proyecto técnico. Divides tareas de desarrollo en subtareas concretas, verificables y de 0.5 a 6 horas. " +
    "Respondes SOLO con JSON válido: un arreglo de objetos {\"title\": string (máx. 90 caracteres, en español, empieza con verbo), \"estimateHours\": number, \"description\": string opcional (1 frase)}. Entre 3 y 8 subtareas. Sin texto fuera del JSON.";
  const prompt = [
    `Proyecto: ${row.p.name}${row.p.description ? ` — ${row.p.description}` : ""}`,
    `Tarea ${row.p.key}-${row.t.number}: ${row.t.title}`,
    row.t.description ? `Descripción:\n${row.t.description}` : null,
    row.t.estimateHours ? `Estimación total actual: ${row.t.estimateHours} h` : null,
    existing.length ? `Subtareas que ya existen (no las repitas):\n${existing.map((e) => `- ${e.title}`).join("\n")}` : null,
  ]
    .filter(Boolean)
    .join("\n\n");
  try {
    const { text, provider } = await askAi(prompt, system);
    const raw = extractJson<unknown>(text);
    const items = z
      .array(z.object({ title: z.string().trim().min(2).max(200), estimateHours: z.coerce.number().min(0.25).max(40), description: z.string().max(500).optional() }))
      .min(1)
      .max(12)
      .parse(raw)
      .map((i) => ({ ...i, title: i.title.slice(0, 200), estimateHours: Math.round(i.estimateHours * 2) / 2 || 0.5 }));
    return { items, provider };
  } catch (err) {
    return { error: err instanceof z.ZodError || err instanceof SyntaxError ? "La IA no devolvió una lista válida. Prueba otra vez." : err instanceof Error ? err.message : "No se pudo desglosar." };
  }
}

/** Crea las subtareas elegidas bajo la tarea padre. */
export async function createSubtasks(parentId: string, items: Suggestion[]) {
  const { user } = await authorize("tasks.edit");
  const list = z
    .array(z.object({ title: z.string().trim().min(1).max(200), estimateHours: z.coerce.number().min(0).max(200), description: z.string().max(2000).optional() }))
    .min(1)
    .max(20)
    .parse(items);
  const row = await projectOf(parentId);
  if (!row) return { error: "La tarea ya no existe." };
  const d = db();
  await d
    .update(schema.projects)
    .set({ taskCounter: sql`${schema.projects.taskCounter} + ${list.length}` })
    .where(eq(schema.projects.id, row.p.id));
  const [{ taskCounter }] = await d.select({ taskCounter: schema.projects.taskCounter }).from(schema.projects).where(eq(schema.projects.id, row.p.id));
  const [last] = await d
    .select({ position: schema.tasks.position })
    .from(schema.tasks)
    .where(and(eq(schema.tasks.projectId, row.p.id), eq(schema.tasks.status, "todo")))
    .orderBy(desc(schema.tasks.position))
    .limit(1);
  let pos = last?.position ?? null;
  const first = taskCounter - list.length + 1;
  await d.insert(schema.tasks).values(
    list.map((it, i) => {
      pos = positionBetween(pos, null);
      return {
        id: newId(),
        projectId: row.p.id,
        parentId,
        number: first + i,
        title: it.title,
        description: it.description || null,
        status: "todo" as const,
        priority: row.t.priority,
        position: pos,
        startDate: row.t.startDate,
        dueDate: row.t.dueDate,
        estimateHours: it.estimateHours || null,
        labels: row.t.labels,
        createdBy: user.id,
      };
    }),
  );
  // La estimación del padre pasa a ser la suma de sus subtareas.
  const [{ total }] = await d
    .select({ total: sql<number>`coalesce(sum(${schema.tasks.estimateHours}), 0)` })
    .from(schema.tasks)
    .where(eq(schema.tasks.parentId, parentId));
  await d.update(schema.tasks).set({ estimateHours: Number(total) || null }).where(eq(schema.tasks.id, parentId));
  await recordActivity({
    actorId: user.id,
    verb: "task.created",
    entityType: "task",
    entityId: parentId,
    projectId: row.p.id,
    summary: `Desglosó ${row.p.key}-${row.t.number} en ${list.length} subtareas`,
  });
  revalidatePath(`/proyectos/${row.p.slug}`, "layout");
  return { ok: true, created: list.length };
}

// ─── Planificador ─────────────────────────────────────────────────

export type { PlanResult, PlannedBlock } from "@/lib/plan-data";

/** Propone bloques de trabajo en los huecos libres del calendario. No escribe nada. */
export async function planPreview(input: PlanInput): Promise<PlanResult> {
  const { user } = await authorize("tasks.edit");
  return buildPlan(user.id, input);
}

/** Reserva en Google Calendar los bloques que el usuario aceptó. */
export async function planCommit(blocks: { taskId: string; start: number; end: number }[]) {
  const { user } = await authorize("tasks.edit");
  const list = z.array(z.object({ taskId: z.string(), start: z.number(), end: z.number() })).min(1).max(80).parse(blocks);
  const [acc] = await googleCalendarAccounts(user.id);
  if (!acc) return { error: "Conecta tu calendario de Google en Calendario › Cuentas." };
  const ids = [...new Set(list.map((b) => b.taskId))];
  const rows = await db()
    .select({ t: schema.tasks, key: schema.projects.key, slug: schema.projects.slug, id: schema.projects.id })
    .from(schema.tasks)
    .innerJoin(schema.projects, eq(schema.tasks.projectId, schema.projects.id))
    .where(inArray(schema.tasks.id, ids));
  const byId = new Map(rows.map((r) => [r.t.id, r]));
  const base = env().APP_URL ?? "";
  let created = 0;
  const firstEvent = new Map<string, string>();
  for (const b of list) {
    const r = byId.get(b.taskId);
    if (!r || b.end <= b.start) continue;
    const id = await createGoogleEvent(acc.id, {
      title: `🛠 ${r.key}-${r.t.number} · ${r.t.title}`,
      start: new Date(b.start).toISOString(),
      end: new Date(b.end).toISOString(),
      allDay: false,
      description: `Bloque de trabajo reservado por Matrix.\n${base}/proyectos/${r.slug}/tareas?t=${r.t.id}`,
    });
    if (!firstEvent.has(b.taskId)) firstEvent.set(b.taskId, id);
    created++;
  }
  for (const [taskId, eventId] of firstEvent) await db().update(schema.tasks).set({ scheduledEventId: eventId, scheduledAt: new Date() }).where(eq(schema.tasks.id, taskId));
  await recordActivity({ actorId: user.id, verb: "calendar.planned", entityType: "settings", summary: `Reservó ${created} bloques de trabajo en el calendario` });
  revalidatePath("/calendario", "layout");
  return { ok: true, created };
}

/** Libera una tarea para que el planificador la vuelva a proponer. */
export async function unscheduleTask(taskId: string) {
  await authorize("tasks.edit");
  await db().update(schema.tasks).set({ scheduledEventId: null, scheduledAt: null }).where(eq(schema.tasks.id, taskId));
  revalidatePath("/calendario/planificar");
  return { ok: true };
}
