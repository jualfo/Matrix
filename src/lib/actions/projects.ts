"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { newId } from "@/lib/crypto";
import { positionBetween } from "@/lib/utils";
import { uniqueSlugAndKey } from "@/lib/projects";
import { PROJECT_STATUSES, TASK_PRIORITIES, TASK_STATUSES } from "@/db/schema";
import { toActionError, type ActionState } from "./result";

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));

const projectInput = z.object({
  name: z.string().trim().min(2, "Pon un nombre de al menos 2 letras").max(120),
  client: optional(120),
  description: optional(4000),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#22c55e"),
  dueDate: z
    .string()
    .optional()
    .transform((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)),
  repo: optional(160),
  clientId: optional(26),
  domain: optional(160),
  server: optional(120),
  serverId: optional(26),
  serverPath: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => (v ? v.replace(/\/+$/, "") || "/" : null))
    .refine((v) => v === null || v.startsWith("/"), "La ruta debe ser absoluta (empieza por /)"),
});

/** Si se eligió un cliente de facturación y no hay texto de cliente, usa su nombre. */
async function withClientName<T extends { clientId: string | null; client: string | null }>(input: T): Promise<T> {
  if (!input.clientId || input.client) return input;
  const [c] = await db().select({ name: schema.clients.name }).from(schema.clients).where(eq(schema.clients.id, input.clientId)).limit(1);
  return { ...input, client: c?.name ?? null };
}

export async function createProject(_prev: ActionState, form: FormData): Promise<ActionState> {
  let slug: string;
  try {
    const { user } = await authorize("projects.edit");
    const input = await withClientName(projectInput.parse(Object.fromEntries(form)));
    const ids = await uniqueSlugAndKey(input.name);
    slug = ids.slug;
    const id = newId();
    await db()
      .insert(schema.projects)
      .values({ id, ...input, ...ids, createdBy: user.id });
    await recordActivity({
      actorId: user.id,
      verb: "project.created",
      entityType: "project",
      entityId: id,
      projectId: id,
      summary: `Creó el proyecto ${input.name}`,
    });
  } catch (err) {
    return toActionError(err);
  }
  revalidatePath("/", "layout");
  redirect(`/proyectos/${slug}`);
}

export async function updateProject(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize("projects.edit");
    const id = z.string().parse(form.get("id"));
    const input = await withClientName(projectInput.extend({ status: z.enum(PROJECT_STATUSES) }).parse(Object.fromEntries(form)));
    await db().update(schema.projects).set(input).where(eq(schema.projects.id, id));
    await recordActivity({
      actorId: user.id,
      verb: "project.updated",
      entityType: "project",
      entityId: id,
      projectId: id,
      summary: `Actualizó el proyecto ${input.name}`,
    });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

export async function deleteProject(form: FormData) {
  const { user } = await authorize("projects.delete");
  const id = z.string().parse(form.get("id"));
  const confirm = String(form.get("confirm") ?? "");
  const d = db();
  const [p] = await d.select().from(schema.projects).where(eq(schema.projects.id, id)).limit(1);
  if (!p || confirm !== p.slug) return;
  await d.delete(schema.tasks).where(eq(schema.tasks.projectId, id));
  await d.delete(schema.milestones).where(eq(schema.milestones.projectId, id));
  await d.delete(schema.projects).where(eq(schema.projects.id, id));
  await recordActivity({ actorId: user.id, verb: "project.deleted", entityType: "project", entityId: id, summary: `Eliminó el proyecto ${p.name}` });
  revalidatePath("/", "layout");
  redirect("/proyectos");
}

// ─── Tareas ───────────────────────────────────────────────────────

const taskInput = z.object({
  projectId: z.string().min(1),
  title: z.string().trim().min(1, "Escribe un título").max(200),
  description: optional(8000),
  status: z.enum(TASK_STATUSES).default("todo"),
  priority: z.enum(TASK_PRIORITIES).default("medium"),
  dueDate: z
    .string()
    .optional()
    .transform((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)),
  startDate: z
    .string()
    .optional()
    .transform((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)),
  estimateHours: z
    .string()
    .optional()
    .transform((v) => {
      const n = Number(String(v ?? "").replace(",", "."));
      return v && Number.isFinite(n) && n > 0 ? Math.min(999, Math.round(n * 10) / 10) : null;
    }),
  labels: z
    .string()
    .optional()
    .transform((v) =>
      (v ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8),
    ),
});

export async function createTask(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize("tasks.edit");
    const input = taskInput.parse(Object.fromEntries(form));
    const d = db();
    const [project] = await d.select().from(schema.projects).where(eq(schema.projects.id, input.projectId)).limit(1);
    if (!project) return { error: "Proyecto no encontrado." };

    // Número correlativo (MTX-12) incrementado de forma atómica.
    await d
      .update(schema.projects)
      .set({ taskCounter: sql`${schema.projects.taskCounter} + 1` })
      .where(eq(schema.projects.id, project.id));
    const [{ taskCounter }] = await d
      .select({ taskCounter: schema.projects.taskCounter })
      .from(schema.projects)
      .where(eq(schema.projects.id, project.id));

    const [last] = await d
      .select({ position: schema.tasks.position })
      .from(schema.tasks)
      .where(and(eq(schema.tasks.projectId, project.id), eq(schema.tasks.status, input.status)))
      .orderBy(desc(schema.tasks.position))
      .limit(1);

    const id = newId();
    await d.insert(schema.tasks).values({
      id,
      ...input,
      number: taskCounter,
      position: positionBetween(last?.position ?? null, null),
      completedAt: input.status === "done" ? new Date() : null,
      createdBy: user.id,
    });
    await recordActivity({
      actorId: user.id,
      verb: "task.created",
      entityType: "task",
      entityId: id,
      projectId: project.id,
      summary: `Creó ${project.key}-${taskCounter}: ${input.title}`,
    });
    revalidatePath(`/proyectos/${project.slug}`, "layout");
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

export async function updateTask(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize("tasks.edit");
    const id = z.string().parse(form.get("id"));
    const input = taskInput.parse(Object.fromEntries(form));
    const d = db();
    const [task] = await d.select().from(schema.tasks).where(eq(schema.tasks.id, id)).limit(1);
    if (!task) return { error: "La tarea ya no existe." };
    await d
      .update(schema.tasks)
      .set({
        title: input.title,
        description: input.description,
        status: input.status,
        priority: input.priority,
        dueDate: input.dueDate,
        startDate: input.startDate,
        estimateHours: input.estimateHours,
        labels: input.labels,
        completedAt: input.status === "done" ? (task.completedAt ?? new Date()) : null,
      })
      .where(eq(schema.tasks.id, id));
    const [project] = await d.select().from(schema.projects).where(eq(schema.projects.id, task.projectId)).limit(1);
    await recordActivity({
      actorId: user.id,
      verb: "task.updated",
      entityType: "task",
      entityId: id,
      projectId: task.projectId,
      summary: `Editó ${project?.key}-${task.number}: ${input.title}`,
    });
    revalidatePath(`/proyectos/${project?.slug}`, "layout");
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

/** Mueve una tarea a otra columna y/o posición del Kanban. */
export async function moveTask(input: { id: string; status: (typeof TASK_STATUSES)[number]; beforeId: string | null; afterId: string | null }) {
  const { user } = await authorize("tasks.edit");
  const parsed = z
    .object({ id: z.string(), status: z.enum(TASK_STATUSES), beforeId: z.string().nullable(), afterId: z.string().nullable() })
    .parse(input);
  const d = db();
  const [task] = await d.select().from(schema.tasks).where(eq(schema.tasks.id, parsed.id)).limit(1);
  if (!task) return;
  const pos = async (id: string | null) =>
    id ? ((await d.select({ p: schema.tasks.position }).from(schema.tasks).where(eq(schema.tasks.id, id)).limit(1))[0]?.p ?? null) : null;
  const position = positionBetween(await pos(parsed.beforeId), await pos(parsed.afterId));
  await d
    .update(schema.tasks)
    .set({
      status: parsed.status,
      position,
      completedAt: parsed.status === "done" ? (task.completedAt ?? new Date()) : null,
    })
    .where(eq(schema.tasks.id, task.id));
  const [project] = await d.select().from(schema.projects).where(eq(schema.projects.id, task.projectId)).limit(1);
  if (task.status !== parsed.status) {
    const labels: Record<string, string> = { todo: "Por hacer", doing: "En curso", review: "En revisión", done: "Hecho" };
    await recordActivity({
      actorId: user.id,
      verb: "task.moved",
      entityType: "task",
      entityId: task.id,
      projectId: task.projectId,
      summary: `Movió ${project?.key}-${task.number} a ${labels[parsed.status]}`,
    });
  }
  revalidatePath(`/proyectos/${project?.slug}`, "layout");
}

export async function deleteTask(form: FormData) {
  const { user } = await authorize("tasks.edit");
  const id = z.string().parse(form.get("id"));
  const d = db();
  const [task] = await d.select().from(schema.tasks).where(eq(schema.tasks.id, id)).limit(1);
  if (!task) return;
  const [project] = await d.select().from(schema.projects).where(eq(schema.projects.id, task.projectId)).limit(1);
  await d.delete(schema.tasks).where(eq(schema.tasks.id, id));
  await recordActivity({
    actorId: user.id,
    verb: "task.deleted",
    entityType: "task",
    entityId: id,
    projectId: task.projectId,
    summary: `Eliminó ${project?.key}-${task.number}: ${task.title}`,
  });
  revalidatePath(`/proyectos/${project?.slug}`, "layout");
}

// ─── Hitos ────────────────────────────────────────────────────────

export async function addMilestone(form: FormData) {
  const { user } = await authorize("projects.edit");
  const data = z
    .object({ projectId: z.string(), name: z.string().trim().min(1).max(160), dueDate: z.string().optional() })
    .parse(Object.fromEntries(form));
  const d = db();
  const id = newId();
  await d.insert(schema.milestones).values({
    id,
    projectId: data.projectId,
    name: data.name,
    dueDate: data.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(data.dueDate) ? data.dueDate : null,
  });
  const [project] = await d.select().from(schema.projects).where(eq(schema.projects.id, data.projectId)).limit(1);
  await recordActivity({ actorId: user.id, verb: "milestone.created", entityType: "project", entityId: id, projectId: data.projectId, summary: `Añadió el hito «${data.name}»` });
  revalidatePath(`/proyectos/${project?.slug}`);
}

export async function toggleMilestone(form: FormData) {
  await authorize("projects.edit");
  const id = z.string().parse(form.get("id"));
  const d = db();
  const [m] = await d.select().from(schema.milestones).where(eq(schema.milestones.id, id)).limit(1);
  if (!m) return;
  await d.update(schema.milestones).set({ done: !m.done }).where(eq(schema.milestones.id, id));
  const [project] = await d.select().from(schema.projects).where(eq(schema.projects.id, m.projectId)).limit(1);
  revalidatePath(`/proyectos/${project?.slug}`);
}

// ─── Asistente de proyecto nuevo ────────────────────────────────────

/** Tareas iniciales según el tipo de proyecto (opcionales). */
const STARTER_TASKS: Record<string, string[]> = {
  web: ["Reunión de arranque y contenido", "Mapa del sitio y estructura", "Diseño de la portada", "Maquetar páginas internas", "Formulario de contacto y SEO básico", "Publicar y conectar el dominio"],
  tienda: ["Catálogo y categorías", "Pasarela de pago", "Envíos e impuestos", "Diseño de tienda y ficha de producto", "Pruebas de compra", "Publicar y conectar el dominio"],
  sistema: ["Requisitos y alcance", "Modelo de datos", "Autenticación y roles", "Módulos principales", "Pruebas y documentación", "Despliegue"],
  soporte: ["Inventario de accesos", "Copias de seguridad", "Actualizaciones pendientes", "Monitoreo"],
};

const wizardInput = projectInput.extend({
  kind: z.enum(["web", "tienda", "sistema", "soporte", "otro"]).default("otro"),
  starterTasks: z.literal("1").optional(),
  ftpProtocol: z.enum(["", "ftp", "ftps", "sftp"]).optional().transform((v) => v || null),
  ftpHost: optional(255),
  ftpPort: z.coerce.number().int().min(1).max(65535).optional().or(z.literal("").transform(() => undefined)),
  ftpUser: optional(120),
  ftpPassword: z.string().max(500).optional(),
  ftpPath: optional(500),
});

/** Crea el proyecto con todo lo que se preguntó en el asistente y devuelve su slug. */
export async function createProjectWizard(form: FormData): Promise<{ ok: true; slug: string } | { ok: false; error: string }> {
  try {
    const { user } = await authorize("projects.edit");
    const raw = wizardInput.parse(Object.fromEntries(form));
    const { kind, starterTasks, ftpProtocol, ftpHost, ftpPort, ftpUser, ftpPassword, ftpPath, ...base } = raw;
    const input = await withClientName(base);
    const ids = await uniqueSlugAndKey(input.name);
    const id = newId();
    const ftp =
      ftpProtocol && ftpHost && ftpUser && ftpPassword
        ? { ftpProtocol, ftpHost, ftpPort: ftpPort ?? (ftpProtocol === "sftp" ? 22 : 21), ftpUser, ftpSecret: (await import("@/lib/vault")).seal(ftpPassword), ftpPath: ftpPath ?? "/public_html" }
        : {};
    const d = db();
    await d.insert(schema.projects).values({ id, ...input, ...ids, ...ftp, createdBy: user.id });
    const tasks = starterTasks ? (STARTER_TASKS[kind] ?? []) : [];
    if (tasks.length) {
      let pos: number | null = null;
      for (const [i, title] of tasks.entries()) {
        pos = positionBetween(pos, null);
        await d.insert(schema.tasks).values({ id: newId(), projectId: id, title, status: "todo", priority: "medium", number: i + 1, position: pos, labels: [], createdBy: user.id });
      }
      await d.update(schema.projects).set({ taskCounter: tasks.length }).where(eq(schema.projects.id, id));
    }
    await recordActivity({ actorId: user.id, verb: "project.created", entityType: "project", entityId: id, projectId: id, summary: `Creó el proyecto ${input.name}${tasks.length ? ` con ${tasks.length} tareas iniciales` : ""}` });
    revalidatePath("/", "layout");
    return { ok: true, slug: ids.slug };
  } catch (err) {
    const r = toActionError(err);
    const field = r && "fieldErrors" in r && r.fieldErrors ? Object.values(r.fieldErrors)[0] : undefined;
    return { ok: false, error: r?.error ?? field ?? "No se pudo crear el proyecto." };
  }
}
