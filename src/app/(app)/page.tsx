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
  const [data, feed] = await Promise.all([dashboardData(), activityFeed({ limit: 8 })]);
  const stats = [
    { label: "Proyectos activos", value: data.activeProjects, icon: FolderKanban, href: "/proyectos?estado=active" },
    { label: "Tareas abiertas", value: data.openTasks, icon: ListTodo, href: "/proyectos" },
    { label: "Hechas esta semana", value: data.doneThisWeek, icon: CheckCircle2, href: "/actividad?tipo=task" },
    { label: "Vencidas", value: data.overdue.length, icon: AlertTriangle, href: "#vencidas", danger: data.overdue.length > 0 },
  ];
  const upcomingModules = MODULES.filter((m) => !m.ready).sort((a, b) => a.phase - b.phase);

  return (
    <div className="grid gap-6">
      <div>
        <p className="text-xs text-muted-foreground">
          {new Date().toLocaleDateString("es-DO", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Santo_Domingo" })}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">
          {greeting()}, {user.name.split(" ")[0]}
        </h1>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href}>
            <Card className="p-4 transition-colors hover:bg-accent/40">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="text-xs">{s.label}</span>
                <s.icon className={`size-4 ${s.danger ? "text-destructive" : ""}`} />
              </div>
              <p className={`mt-2 text-2xl font-semibold tabular-nums ${s.danger ? "text-destructive" : ""}`}>{s.value}</p>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="grid gap-4 lg:col-span-2">
          {data.overdue.length > 0 && (
            <Card id="vencidas">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-destructive">
                  <AlertTriangle className="size-4" /> Tareas vencidas
                </CardTitle>
              </CardHeader>
              <CardContent>
                <TaskRows rows={data.overdue} />
              </CardContent>
            </Card>
          )}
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
          <Card>
            <CardHeader>
              <CardTitle>Lo que viene en Matrix</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {upcomingModules.map((m) => (
                <Link key={m.id} href={m.href} className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-xs hover:bg-accent">
                  <m.icon className="size-4 text-muted-foreground" />
                  <span className="truncate">{m.label}</span>
                  <span className="ml-auto font-mono text-[10px] text-muted-foreground">F{m.phase}</span>
                </Link>
              ))}
            </CardContent>
          </Card>
        </div>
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
      </div>
    </div>
  );
}

type Row = Awaited<ReturnType<typeof dashboardData>>["upcoming"][number];
function TaskRows({ rows }: { rows: Row[] }) {
  return (
    <ul className="divide-y divide-border">
      {rows.map(({ task, projectSlug, projectKey, projectColor }) => (
        <li key={task.id}>
          <Link href={`/proyectos/${projectSlug}/tareas?t=${task.id}`} className="flex items-center gap-3 py-2 hover:text-foreground">
            <span className="size-2 rounded-full" style={{ background: projectColor }} />
            <span className="font-mono text-[11px] text-muted-foreground">
              {projectKey}-{task.number}
            </span>
            <span className="truncate text-[13px]">{task.title}</span>
            <span className="ml-auto shrink-0 text-xs text-muted-foreground">{formatDate(task.dueDate)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
