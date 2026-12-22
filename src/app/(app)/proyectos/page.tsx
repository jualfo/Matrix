import Link from "next/link";
import { CalendarDays, FolderKanban, GitBranch, Globe } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { listProjects } from "@/lib/queries";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty";
import { NewProjectDialog } from "@/components/projects/new-project-dialog";
import { STATUS_LABELS } from "@/components/projects/project-form";
import { PROJECT_STATUSES, type ProjectStatus } from "@/db/schema";
import { formatDate } from "@/lib/utils";
import { asc } from "drizzle-orm";
import { db, schema } from "@/db";
import { can } from "@/lib/auth/permissions";
import { clientList } from "@/lib/billing/queries";

export const metadata = { title: "Proyectos" };

const TONE = { active: "success", paused: "warning", done: "info", archived: "neutral" } as const;

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  const { user } = await requireUser();
  const { estado } = await searchParams;
  const [clients, servers] = await Promise.all([
    clientList().then((l) => l.map((c) => ({ id: c.id, name: c.name }))),
    can(user.role, "infra.manage") ? db().select({ id: schema.servers.id, name: schema.servers.name, host: schema.servers.host }).from(schema.servers).orderBy(asc(schema.servers.name)) : Promise.resolve([]),
  ]);
  const status = PROJECT_STATUSES.includes(estado as ProjectStatus) ? (estado as ProjectStatus) : undefined;
  const projects = await listProjects(status);

  return (
    <>
      <PageHeader
        title={status ? `Proyectos · ${STATUS_LABELS[status]}` : "Proyectos"}
        description="Todo lo de cada proyecto en un solo sitio."
        actions={<NewProjectDialog clients={clients} servers={servers} />}
      />
      {projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={status ? "No hay proyectos con ese estado" : "Aún no tienes proyectos"}
          description="Crea el primero para empezar a organizar tareas, entregas y accesos."
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => {
            const pct = p.stats.total ? Math.round((p.stats.done / p.stats.total) * 100) : 0;
            return (
              <Link key={p.id} href={`/proyectos/${p.slug}`}>
                <Card className="group grid h-full gap-4 p-4 transition-colors hover:bg-accent/40">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg font-mono text-[11px] font-bold text-white" style={{ background: p.color }}>
                        {p.key.slice(0, 3)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium">{p.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{p.client ?? "Proyecto propio"}</p>
                      </div>
                    </div>
                    <Badge tone={TONE[p.status]}>{STATUS_LABELS[p.status]}</Badge>
                  </div>
                  <div className="grid gap-1.5">
                    <div className="flex justify-between text-[11px] text-muted-foreground">
                      <span>
                        {p.stats.done}/{p.stats.total} tareas
                      </span>
                      <span className="tabular-nums">{pct}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: p.color }} />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                    {p.dueDate && (
                      <span className="flex items-center gap-1">
                        <CalendarDays className="size-3" /> {formatDate(p.dueDate)}
                      </span>
                    )}
                    {p.repo && (
                      <span className="flex items-center gap-1">
                        <GitBranch className="size-3" /> {p.repo}
                      </span>
                    )}
                    {p.domain && (
                      <span className="flex items-center gap-1">
                        <Globe className="size-3" /> {p.domain}
                      </span>
                    )}
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
