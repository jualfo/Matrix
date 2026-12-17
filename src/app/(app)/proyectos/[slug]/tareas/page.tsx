import { getProjectBySlug, projectTasks } from "@/lib/queries";
import { KanbanBoard } from "@/components/projects/kanban-board";

export const metadata = { title: "Tareas" };

export default async function TasksPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ t?: string }> }) {
  const p = await getProjectBySlug((await params).slug);
  const { t } = await searchParams;
  const tasks = await projectTasks(p.id);
  return <KanbanBoard project={{ id: p.id, key: p.key, color: p.color }} tasks={tasks} openTaskId={t} />;
}
