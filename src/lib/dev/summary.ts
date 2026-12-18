import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { dashboardData, listProjects } from "@/lib/queries";
import { calendarItems } from "@/lib/calendar";
import { addDays, localDayStartUtc, timeOf, todayLocal } from "@/lib/dates";
import { formatMoney, round2 } from "@/lib/billing/money";

/** Resumen hablado y en datos (para Alexa / Home Assistant / Claude). */
export async function buildSummary(userId: string) {
  const today = todayLocal();
  const d = db();
  const [dash, projects, alerts, owed, agenda] = await Promise.all([
    dashboardData(),
    listProjects("active"),
    d.select({ title: schema.alerts.title, severity: schema.alerts.severity }).from(schema.alerts).where(isNull(schema.alerts.readAt)).orderBy(desc(schema.alerts.id)).limit(10),
    d
      .select({ i: schema.invoices, client: schema.clients.name })
      .from(schema.invoices)
      .innerJoin(schema.clients, eq(schema.invoices.clientId, schema.clients.id))
      .where(and(eq(schema.invoices.status, "issued"), eq(schema.invoices.kind, "invoice"))),
    calendarItems(userId, localDayStartUtc(today), localDayStartUtc(addDays(today, 1))).then((r) => r.items),
  ]);
  const receivable = round2(owed.reduce((n, { i }) => n + (i.total - i.itbisWithheld - i.isrWithheld - i.amountPaid) * (i.currency === "USD" ? i.exchangeRate : 1), 0));
  const overdue = owed.filter(({ i }) => i.dueDate && i.dueDate < today);
  const parts = [
    `Tienes ${projects.length} proyectos activos y ${dash.openTasks} tareas abiertas.`,
    dash.overdue.length ? `${dash.overdue.length} tareas están vencidas.` : "No hay tareas vencidas.",
    agenda.length
      ? `Hoy tienes ${agenda.length} ${agenda.length === 1 ? "cosa" : "cosas"} en agenda: ${agenda
          .slice(0, 5)
          .map((a) => (a.allDay ? a.title : `${a.title} a las ${timeOf(a.start)}`))
          .join("; ")}.`
      : "No tienes eventos hoy.",
    receivable ? `Por cobrar: ${formatMoney(receivable)}${overdue.length ? `, ${overdue.length} facturas vencidas` : ""}.` : "No hay cobros pendientes.",
    alerts.length ? `Hay ${alerts.length} alertas sin leer${alerts.some((a) => a.severity === "critical") ? ", alguna crítica" : ""}.` : "Sin alertas.",
  ];
  return {
    speech: parts.join(" "),
    date: today,
    projects: projects.map((p) => ({ slug: p.slug, name: p.name, client: p.client, tasks: p.stats, dueDate: p.dueDate })),
    tasks: { open: dash.openTasks, doneThisWeek: dash.doneThisWeek, overdue: dash.overdue.map((t) => ({ key: `${t.projectKey}-${t.task.number}`, title: t.task.title, dueDate: t.task.dueDate })) },
    agendaToday: agenda.map((a) => ({ title: a.title, start: a.start, end: a.end, allDay: a.allDay, source: a.source })),
    receivable: { total: receivable, currency: "DOP", overdue: overdue.length },
    alerts,
  };
}
