import Link from "next/link";
import { getProjectBySlug, projectMilestones, projectTasks } from "@/lib/queries";
import { KanbanBoard } from "@/components/projects/kanban-board";
import { Gantt } from "@/components/projects/gantt";
import { getSession } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { cn } from "@/lib/utils";

export const metadata = { title: "Tareas" };

export default async function TasksPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ t?: string; vista?: string }> }) {
  const p = await getProjectBySlug((await params).slug);
  const { t, vista } = await searchParams;
  const tasks = await projectTasks(p.id);
  const gantt = vista === "cronograma";
  const tabs = (
    <nav className="flex w-fit gap-1 rounded-lg bg-muted p-1 text-xs" aria-label="Vista de tareas">
      {[
        ["Tablero", `/proyectos/${p.slug}/tareas`, !gantt],
        ["Cronograma", `/proyectos/${p.slug}/tareas?vista=cronograma`, gantt],
      ].map(([label, href, on]) => (
        <Link key={label as string} href={href as string} aria-current={on ? "page" : undefined} className={cn("rounded-md px-3 py-1.5", on ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground")}>
          {label}
        </Link>
      ))}
    </nav>
  );
  if (!gantt)
    return (
      <div className="grid gap-4">
        {tabs}
        <KanbanBoard project={{ id: p.id, key: p.key, color: p.color }} tasks={tasks} openTaskId={t} />
      </div>
    );
  const s = await getSession();
  const milestones = await projectMilestones(p.id);
  return (
    <div className="grid gap-4">
      {tabs}
      <Gantt
        canEdit={!!s && can(s.user.role, "tasks.edit")}
        tasks={tasks.map((x) => ({
          id: x.id,
          label: `${p.key}-${x.number}`,
          title: x.title,
          status: x.status,
          startDate: x.startDate,
          dueDate: x.dueDate,
          estimateHours: x.estimateHours,
          color: p.color,
          href: `/proyectos/${p.slug}/tareas?t=${x.id}`,
          group: p.name,
          parentId: x.parentId,
        }))}
        milestones={milestones.filter((m) => m.dueDate).map((m) => ({ id: m.id, name: m.name, dueDate: m.dueDate!, done: m.done, group: p.name, color: p.color }))}
      />
    </div>
  );
}
