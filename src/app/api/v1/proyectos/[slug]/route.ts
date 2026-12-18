import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { apiCaller } from "@/lib/dev/api-auth";
import { projectMilestones, projectTasks, taskCounts } from "@/lib/queries";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const c = await apiCaller(req);
  if (c instanceof NextResponse) return c;
  const [p] = await db().select().from(schema.projects).where(eq(schema.projects.slug, (await params).slug)).limit(1);
  if (!p || (c.projectId && c.projectId !== p.id)) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  const [tasks, milestones, counts] = await Promise.all([projectTasks(p.id), projectMilestones(p.id), taskCounts(p.id)]);
  return NextResponse.json({
    slug: p.slug,
    key: p.key,
    name: p.name,
    client: p.client,
    status: p.status,
    description: p.description,
    dueDate: p.dueDate,
    counts,
    milestones: milestones.map((m) => ({ name: m.name, dueDate: m.dueDate, done: m.done })),
    tasks: tasks.map((t) => ({ key: `${p.key}-${t.number}`, title: t.title, status: t.status, priority: t.priority, dueDate: t.dueDate, labels: t.labels })),
  });
}
