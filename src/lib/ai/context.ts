import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { dashboardData, activityFeed, projectTasks, projectMilestones, listProjects } from "@/lib/queries";
import { todayLocal } from "@/lib/dates";
import { formatMoney } from "@/lib/billing/money";

const BASE = `Eres la IA de Matrix, el centro de control personal de Julio Alfonso Jiménez Salazar, desarrollador web independiente en Santo Domingo (República Dominicana).
Responde en español de forma clara y directa. Usa Markdown cuando ayude (listas, tablas, bloques de código).
No tienes herramientas: no puedes ejecutar acciones ni comandos; si algo requiere hacerse en Matrix, explica cómo.`;

/** Resumen vivo de Matrix para dar contexto (sin secretos). */
/** Estado de Matrix para la IA. Las facturas (montos por cliente) solo entran si quien pregunta puede ver la facturación. */
export async function matrixContext(opts: { billing: boolean }): Promise<string> {
  const d = db();
  const today = todayLocal();
  const [dash, projects, alerts, invoices] = await Promise.all([
    dashboardData(),
    listProjects(),
    d.select({ title: schema.alerts.title, severity: schema.alerts.severity }).from(schema.alerts).where(isNull(schema.alerts.readAt)).orderBy(desc(schema.alerts.id)).limit(10),
    opts.billing
      ? d
          .select({ i: schema.invoices, client: schema.clients.name })
          .from(schema.invoices)
          .innerJoin(schema.clients, eq(schema.invoices.clientId, schema.clients.id))
          .where(and(eq(schema.invoices.status, "issued"), eq(schema.invoices.kind, "invoice")))
          .limit(20)
      : Promise.resolve([]),
  ]);
  const lines = [
    `Hoy es ${today}.`,
    `Proyectos activos (${projects.length}):`,
    ...projects.slice(0, 25).map((p) => `- ${p.name} [${p.key}] (${p.status}) cliente: ${p.client ?? "propio"} · tareas ${p.stats.done}/${p.stats.total}${p.dueDate ? ` · entrega ${p.dueDate}` : ""}`),
    `Tareas abiertas: ${dash.openTasks}; hechas esta semana: ${dash.doneThisWeek}.`,
    dash.overdue.length ? `Tareas vencidas: ${dash.overdue.map((t) => `${t.projectKey}-${t.task.number} ${t.task.title} (${t.task.dueDate})`).join("; ")}` : "Sin tareas vencidas.",
    dash.upcoming.length ? `Próximas entregas: ${dash.upcoming.map((t) => `${t.projectKey}-${t.task.number} ${t.task.title} (${t.task.dueDate})`).join("; ")}` : "",
    !opts.billing
      ? ""
      : invoices.length
      ? `Facturas por cobrar: ${invoices.map(({ i, client }) => `${i.encf ?? "#" + i.number} ${client} ${formatMoney(i.total - i.itbisWithheld - i.isrWithheld - i.amountPaid, i.currency)}${i.dueDate ? ` vence ${i.dueDate}` : ""}`).join("; ")}`
      : "Sin facturas por cobrar.",
    alerts.length ? `Alertas sin leer: ${alerts.map((a) => `[${a.severity}] ${a.title}`).join("; ")}` : "Sin alertas pendientes.",
  ];
  return lines.filter(Boolean).join("\n");
}

export async function projectContext(projectId: string): Promise<string> {
  const d = db();
  const [p] = await d.select().from(schema.projects).where(eq(schema.projects.id, projectId)).limit(1);
  if (!p) return "";
  const [tasks, milestones, feed] = await Promise.all([projectTasks(p.id), projectMilestones(p.id), activityFeed({ projectId: p.id, limit: 15 })]);
  const open = tasks.filter((t) => t.status !== "done");
  return [
    `Proyecto: ${p.name} [${p.key}] · estado ${p.status} · cliente ${p.client ?? "propio"}${p.dueDate ? ` · entrega ${p.dueDate}` : ""}`,
    p.description ? `Descripción: ${p.description}` : "",
    [p.repo && `Repo: ${p.repo}`, p.domain && `Dominio: ${p.domain}`, p.server && `Servidor: ${p.server}`].filter(Boolean).join(" · "),
    `Tareas abiertas (${open.length}):`,
    ...open.slice(0, 40).map((t) => `- ${p.key}-${t.number} [${t.status}/${t.priority}] ${t.title}${t.dueDate ? ` (vence ${t.dueDate})` : ""}`),
    `Tareas hechas: ${tasks.length - open.length}.`,
    milestones.length ? `Hitos: ${milestones.map((m) => `${m.done ? "✓" : "○"} ${m.name}${m.dueDate ? ` (${m.dueDate})` : ""}`).join("; ")}` : "",
    feed.length ? `Actividad reciente: ${feed.map((f) => f.activity.summary).join("; ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function systemPrompt(opts: { useContext: boolean; projectId?: string | null; billing: boolean }) {
  const parts = [BASE];
  if (opts.projectId) parts.push(`\n## Contexto del proyecto\n${await projectContext(opts.projectId)}`);
  if (opts.useContext) parts.push(`\n## Estado actual de Matrix\n${await matrixContext({ billing: opts.billing })}`);
  return parts.join("\n");
}

/** Historial reciente como texto (las CLIs reciben un único prompt por turno). */
export function transcript(messages: { role: string; content: string }[], latest: string) {
  const recent = messages.slice(-16);
  if (!recent.length) return latest;
  const hist = recent.map((m) => `${m.role === "user" ? "Usuario" : "Asistente"}: ${m.content}`).join("\n\n");
  return `Conversación hasta ahora:\n\n${hist}\n\n---\n\nNuevo mensaje del usuario:\n${latest}`;
}

