import Link from "next/link";
import { CalendarDays, CheckCircle2, Circle, GitBranch, Globe, Server } from "lucide-react";
import { getProjectBySlug, activityFeed, projectMilestones, taskCounts } from "@/lib/queries";
import { addMilestone, toggleMilestone } from "@/lib/actions/projects";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ActivityList } from "@/components/activity/activity-list";
import { PROJECT_SECTIONS } from "@/lib/project-sections";
import { daysUntil, formatDate } from "@/lib/utils";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getProjectBySlug((await params).slug);
  return { title: p.name };
}

const COLS = [
  { id: "todo", label: "Por hacer" },
  { id: "doing", label: "En curso" },
  { id: "review", label: "En revisión" },
  { id: "done", label: "Hecho" },
] as const;

export default async function ProjectOverview({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getProjectBySlug((await params).slug);
  const [counts, milestones, feed] = await Promise.all([taskCounts(p.id), projectMilestones(p.id), activityFeed({ projectId: p.id, limit: 8 })]);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const pct = total ? Math.round((counts.done / total) * 100) : 0;
  const daysLeft = daysUntil(p.dueDate);
  const links = [
    { icon: GitBranch, label: "Repositorio", value: p.repo, href: p.repo ? `https://github.com/${p.repo}` : null },
    { icon: Globe, label: "Dominio", value: p.domain, href: p.domain ? `https://${p.domain}` : null },
    { icon: Server, label: "Servidor", value: p.server, href: null },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="grid gap-4 lg:col-span-2">
        <Card>
          <CardHeader>
            <CardTitle>Progreso</CardTitle>
            <Link href={`/proyectos/${p.slug}/tareas`} className="text-xs text-muted-foreground hover:text-foreground">
              Abrir tablero
            </Link>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="flex items-end gap-3">
              <span className="text-3xl font-semibold tabular-nums">{pct}%</span>
              <span className="pb-1 text-xs text-muted-foreground">
                {counts.done} de {total} tareas hechas
              </span>
              {daysLeft !== null && (
                <span className={`ml-auto pb-1 text-xs ${daysLeft < 0 ? "text-destructive" : "text-muted-foreground"}`}>
                  <CalendarDays className="mr-1 inline size-3.5" />
                  {daysLeft < 0 ? `Vencido hace ${-daysLeft} días` : daysLeft === 0 ? "Se entrega hoy" : `Faltan ${daysLeft} días`}
                </span>
              )}
            </div>
            <div className="flex h-2 overflow-hidden rounded-full bg-muted">
              {total > 0 &&
                COLS.map((c, i) => (
                  <div
                    key={c.id}
                    style={{ width: `${(counts[c.id] / total) * 100}%`, background: p.color, opacity: 0.25 + i * 0.25 }}
                  />
                ))}
            </div>
            <div className="grid grid-cols-4 gap-2">
              {COLS.map((c) => (
                <Link key={c.id} href={`/proyectos/${p.slug}/tareas`} className="rounded-lg border border-border p-3 hover:bg-accent/40">
                  <p className="text-[11px] text-muted-foreground">{c.label}</p>
                  <p className="text-lg font-semibold tabular-nums">{counts[c.id]}</p>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>

        {p.description && (
          <Card>
            <CardHeader>
              <CardTitle>Descripción</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-muted-foreground">{p.description}</p>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Hitos</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            {milestones.length > 0 && (
              <ul className="grid gap-1">
                {milestones.map((m) => (
                  <li key={m.id}>
                    <form action={toggleMilestone}>
                      <input type="hidden" name="id" value={m.id} />
                      <button className="flex w-full items-center gap-2 rounded-md px-1 py-1.5 text-left text-[13px] hover:bg-accent/40">
                        {m.done ? <CheckCircle2 className="size-4 text-success" /> : <Circle className="size-4 text-muted-foreground" />}
                        <span className={m.done ? "text-muted-foreground line-through" : ""}>{m.name}</span>
                        <span className="ml-auto text-xs text-muted-foreground">{formatDate(m.dueDate)}</span>
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <form action={addMilestone} className="flex gap-2">
              <input type="hidden" name="projectId" value={p.id} />
              <Input name="name" placeholder="Nuevo hito (p. ej. Entrega del diseño)" required className="h-8" />
              <Input type="date" name="dueDate" className="h-8 w-40" />
              <Button size="sm" variant="secondary">
                Añadir
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Todo el proyecto</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PROJECT_SECTIONS.filter((s) => s.id && s.id !== "ajustes").map((s) => (
              <Link
                key={s.id}
                href={`/proyectos/${p.slug}/${s.id}`}
                className="rounded-md border border-border px-3 py-2 text-xs hover:bg-accent/40"
              >
                {s.label}
                {!s.ready && <span className="block text-[10px] text-muted-foreground">Próximamente</span>}
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="grid content-start gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Conexiones</CardTitle>
            <Link href={`/proyectos/${p.slug}/ajustes`} className="text-xs text-muted-foreground hover:text-foreground">
              Editar
            </Link>
          </CardHeader>
          <CardContent className="grid gap-2">
            {links.map((l) => (
              <div key={l.label} className="flex items-center gap-2 text-[13px]">
                <l.icon className="size-4 text-muted-foreground" />
                <span className="text-muted-foreground">{l.label}</span>
                {l.value ? (
                  l.href ? (
                    <a href={l.href} target="_blank" rel="noreferrer" className="ml-auto truncate hover:underline">
                      {l.value}
                    </a>
                  ) : (
                    <span className="ml-auto truncate">{l.value}</span>
                  )
                ) : (
                  <span className="ml-auto text-xs text-muted-foreground">Sin conectar</span>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Actividad</CardTitle>
            <Link href={`/proyectos/${p.slug}/actividad`} className="text-xs text-muted-foreground hover:text-foreground">
              Ver todo
            </Link>
          </CardHeader>
          <CardContent>
            <ActivityList items={feed} compact />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
