import { and, asc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/ui/page-header";
import { Gantt } from "@/components/projects/gantt";

export const metadata = { title: "Cronograma" };

export default async function TimelinePage() {
  const { user } = await requireUser();
  const d = db();
  const projects = await d.select().from(schema.projects).where(inArray(schema.projects.status, ["active", "paused"])).orderBy(asc(schema.projects.name));
  const ids = projects.map((p) => p.id);
  const [tasks, milestones] = ids.length
    ? await Promise.all([
        d.select().from(schema.tasks).where(inArray(schema.tasks.projectId, ids)),
        d.select().from(schema.milestones).where(and(inArray(schema.milestones.projectId, ids), eq(schema.milestones.done, false))),
      ])
    : [[], []];
  const byId = new Map(projects.map((p) => [p.id, p]));
  return (
    <>
      <PageHeader title="Cronograma" description="Todas las tareas con fecha de tus proyectos activos, en una sola línea de tiempo. Arrastra para reprogramar." />
      <Gantt
        canEdit={can(user.role, "tasks.edit")}
        tasks={tasks.map((t) => {
          const p = byId.get(t.projectId)!;
          return { id: t.id, label: `${p.key}-${t.number}`, title: t.title, status: t.status, startDate: t.startDate, dueDate: t.dueDate, estimateHours: t.estimateHours, color: p.color, href: `/proyectos/${p.slug}/tareas?t=${t.id}`, group: p.name, parentId: t.parentId };
        })}
        milestones={milestones.filter((m) => m.dueDate).map((m) => {
          const p = byId.get(m.projectId)!;
          return { id: m.id, name: m.name, dueDate: m.dueDate!, done: m.done, group: p.name, color: p.color };
        })}
      />
    </>
  );
}
