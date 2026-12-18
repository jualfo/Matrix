import { readPanel } from "@/lib/actions/panel";
import { PanelEditor } from "@/components/panel-editor";
import { Sparkline } from "@/components/arc/sparkline/sparkline";
import { AnimatedCounter } from "@/components/arc/animated-counter/animated-counter";
import Link from "next/link";
import { AlertTriangle, CalendarClock, CheckCircle2, FolderKanban, ListTodo } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { activityFeed, dashboardData } from "@/lib/queries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ActivityList } from "@/components/activity/activity-list";
import { formatDate } from "@/lib/utils";
import { MODULES } from "@/lib/modules";

export const metadata = { title: "Inicio" };

function greeting() {
  const h = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "America/Santo_Domingo" }));
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}

export default async function HomePage() {
  const { user } = await requireUser();
  const [data, feed, panel] = await Promise.all([dashboardData(), activityFeed({ limit: 8 }), readPanel()]);
  const stats = [
    { label: "Proyectos activos", value: data.activeProjects, icon: FolderKanban, href: "/proyectos?estado=active" },
    { label: "Tareas abiertas", value: data.openTasks, icon: ListTodo, href: "/proyectos" },
    { label: "Hechas en 7 días", value: data.doneThisWeek, icon: CheckCircle2, href: "/actividad?tipo=task" },
    { label: "Vencidas", value: data.overdueTotal, icon: AlertTriangle, href: data.overdueTotal && !panel.hidden.includes("deadlines") ? "#vencidas" : "/proyectos", danger: data.overdue.length > 0 },
  ];
  const links = panel.shortcuts.flatMap(id => MODULES.filter(m => m.id === id && m.ready));
  const parts = {
    links: links.length ? <nav aria-label="Accesos rápidos" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2">
      {links.map(m => <Link key={m.id} href={m.href} className="flex min-w-0 items-center gap-2 rounded-xl border bg-card px-3 py-3 text-sm font-medium transition hover:bg-accent">
        <m.icon className="size-4 shrink-0 text-brand"/><span className="truncate">{m.label}</span>
      </Link>)}
    </nav> : null,
    stats: (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href}>
            <Card className="h-full p-4 transition hover:border-ring/50 hover:shadow-sm motion-safe:hover:-translate-y-0.5">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs">{s.label}</span>
                <s.icon className={`size-4 ${s.danger ? "text-destructive" : ""}`} />
              </div>
              <p className={`mt-2 text-2xl font-semibold tabular-nums ${s.danger ? "text-destructive" : ""}`}><AnimatedCounter value={s.value} animateOnView locale="es-DO" /></p>
            </Card>
          </Link>
        ))}
      </div>

    ),
    deadlines: <div className="grid min-w-0 gap-4">
      <Card className="min-w-0 p-4"><Sparkline label="Vencimientos · 7 días" data={data.week.map(d => d.n)} labels={data.week.map(d => d.date.slice(5).split("-").reverse().join("/"))} width={550} height={76} /></Card>
          {data.openTasks > 0 && (
            <Card className="grid gap-3 p-4">
              <CardTitle>Plazos de tareas abiertas</CardTitle>
              <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div className="h-full bg-destructive" style={{ width: `${100 * data.overdueTotal / data.openTasks}%` }} />
              </div>
              <div className="flex justify-between gap-2 text-xs text-muted-foreground">
                <span>{data.overdueTotal} vencidas</span>
                <span>{data.openTasks - data.overdueTotal} sin vencer o sin fecha</span>
              </div>
            </Card>
          )}
          {data.overdue.length > 0 && (
            <Card id="vencidas">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-destructive">
                  <AlertTriangle className="size-4" /> Tareas vencidas
                </CardTitle>
              </CardHeader>
              <CardContent>
                <TaskRows rows={data.overdue} />
                {data.overdueTotal > data.overdue.length && (
                  <p className="mt-2 text-xs text-muted-foreground">Se muestran las {data.overdue.length} más antiguas de {data.overdueTotal}.</p>
                )}
              </CardContent>
            </Card>
          )}
    </div>,
    agenda: (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarClock className="size-4 text-muted-foreground" /> Próximas entregas
              </CardTitle>
            </CardHeader>
            <CardContent>
              {data.upcoming.length ? (
                <TaskRows rows={data.upcoming} />
              ) : (
                <p className="py-4 text-xs text-muted-foreground">No hay tareas con fecha. Ponles fecha en el tablero de cada proyecto.</p>
              )}
            </CardContent>
          </Card>
    ),
    activity: (
        <Card>
          <CardHeader>
            <CardTitle>Actividad</CardTitle>
            <Link href="/actividad" className="text-xs text-muted-foreground hover:text-foreground">
              Ver todo
            </Link>
          </CardHeader>
          <CardContent>
            <ActivityList items={feed} compact />
          </CardContent>
        </Card>
    ),
  };
  return <div className="grid min-w-0 grid-cols-1 gap-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-xs text-muted-foreground">{new Date().toLocaleDateString("es-DO", { weekday:"long",day:"numeric",month:"long",timeZone:"America/Santo_Domingo" })}</p>
        <h1 className="text-2xl font-semibold tracking-tight">{greeting()}, {user.name.split(" ")[0]}</h1>
      </div>
      <PanelEditor initial={panel} />
    </div>
    <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-2">
      {panel.order.filter(id => !panel.hidden.includes(id) && parts[id]).map(id =>
        <section key={id} className={id === "links" || id === "stats" ? "min-w-0 lg:col-span-2" : "min-w-0 last:odd:lg:col-span-2"}>{parts[id]}</section>)}
    </div>
  </div>;
}

type Row = Awaited<ReturnType<typeof dashboardData>>["upcoming"][number];
function TaskRows({ rows }: { rows: Row[] }) {
  return (
    <ul className="divide-y divide-border">
      {rows.map(({ task, projectSlug, projectKey, projectColor }) => (
        <li key={task.id}>
          <Link href={`/proyectos/${projectSlug}/tareas?t=${task.id}`} className="flex items-center gap-3 py-2 hover:text-foreground">
            <span className="size-2 shrink-0 rounded-full" style={{ background: projectColor }} />
            <span className="font-mono text-[11px] text-muted-foreground">
              {projectKey}-{task.number}
            </span>
            <span className="min-w-0 flex-1 truncate text-[13px]">{task.title}</span>
            <span className="ml-auto shrink-0 text-xs text-muted-foreground">{formatDate(task.dueDate)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
