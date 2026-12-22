import Link from "next/link";
import { asc, ne } from "drizzle-orm";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { calendarItems, googleCalendarAccounts, type CalItem } from "@/lib/calendar";
import { addDays, dayOf, formatDayLong, localDayStartUtc, startOfMonth, startOfWeek, todayLocal, weekdayMon } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EventChip } from "@/components/calendar/event-chip";
import { NewEvent } from "@/components/calendar/new-event";
import { WeekBoard } from "@/components/calendar/week-board";
import { MonthBoard } from "@/components/calendar/month-board";
import { cn } from "@/lib/utils";

export const metadata = { title: "Calendario" };
const DOW = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ vista?: string; fecha?: string }> }) {
  const { user } = await requireUser();
  const sp = await searchParams;
  const view = sp.vista === "mes" ? "mes" : sp.vista === "agenda" ? "agenda" : "semana";
  const today = todayLocal();
  const anchor = sp.fecha && /^\d{4}-\d{2}-\d{2}$/.test(sp.fecha) ? sp.fecha : today;

  let from: string, days: number;
  if (view === "semana") {
    // El tablero navega sin recargar: se cargan cuatro semanas antes y ocho después.
    from = addDays(startOfWeek(anchor), -28);
    days = 84;
  } else if (view === "mes") {
    from = startOfWeek(startOfMonth(anchor));
    days = 42;
  } else {
    from = anchor;
    days = 30;
  }
  const to = addDays(from, days);
  const [{ items, errors }, calendars, projects] = await Promise.all([
    calendarItems(user.id, localDayStartUtc(from), localDayStartUtc(to)),
    googleCalendarAccounts(user.id),
    db().select({ id: schema.projects.id, name: schema.projects.name }).from(schema.projects).where(ne(schema.projects.status, "archived")).orderBy(asc(schema.projects.name)),
  ]);

  const byDay = new Map<string, CalItem[]>();
  for (const it of items) {
    // Los eventos de varios días se muestran en cada día que cubren.
    const s = dayOf(it.start);
    let e = dayOf(it.end);
    if (it.allDay && it.source === "google" && e > s) e = addDays(e, -1);
    for (let d = s; d <= e && d < to; d = addDays(d, 1)) {
      if (d < from) continue;
      byDay.set(d, [...(byDay.get(d) ?? []), it]);
    }
  }

  const step = view === "semana" ? 7 : view === "agenda" ? 30 : 0;
  const prev = view === "mes" ? addDays(startOfMonth(anchor), -1) : addDays(anchor, -step);
  const next = view === "mes" ? addDays(startOfMonth(anchor), 32) : addDays(anchor, step);
  const link = (fecha: string, v = view) => `/calendario?${new URLSearchParams({ vista: v, fecha })}`;
  const title =
    view === "mes"
      ? new Date(`${anchor}T12:00:00Z`).toLocaleDateString("es-DO", { month: "long", year: "numeric", timeZone: "UTC" })
      : `${formatDayLong(from)} – ${formatDayLong(addDays(to, -1))}`;

  return (
    <>
      <PageHeader
        title="Calendario"
        description={calendars.length ? `Google Calendar: ${calendars.map((c) => c.account).join(", ")}` : "Conecta Google en Correo › Cuentas para ver tu Google Calendar."}
        actions={view !== "agenda" ? undefined : <NewEvent day={anchor} calendars={calendars.map((c) => ({ id: c.id, account: c.account }))} projects={projects} />}
      />
      {view === "mes" ? (
        <>
          <div className="mb-3 flex justify-end">
            <ViewTabs view={view} link={(v) => link(anchor, v)} />
          </div>
          {errors.length > 0 && <p className="mb-3 text-xs text-destructive">{errors.join(" · ")}</p>}
          <MonthBoard items={items} anchor={anchor} today={today} google={calendars.map((c) => ({ id: c.id, account: c.account }))} user={{ id: user.id, name: user.name, email: user.email, image: user.image }} />
        </>
      ) : view === "semana" ? (
        <>
          <div className="mb-3 flex justify-end">
            <ViewTabs view={view} link={(v) => link(anchor, v)} />
          </div>
          <WeekBoard items={items} range={{ from, to }} anchor={anchor} google={calendars.map((c) => ({ id: c.id, account: c.account }))} errors={errors} />
        </>
      ) : (
      <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="icon-sm">
          <Link href={link(prev)} aria-label="Anterior">
            <ChevronLeft />
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link href={link(today)}>Hoy</Link>
        </Button>
        <Button asChild variant="outline" size="icon-sm">
          <Link href={link(next)} aria-label="Siguiente">
            <ChevronRight />
          </Link>
        </Button>
        <span className="ml-2 text-sm font-medium capitalize">{title}</span>
        <div className="ml-auto">
          <ViewTabs view={view} link={(v) => link(anchor, v)} />
        </div>
      </div>
      {errors.length > 0 && <p className="mb-3 text-xs text-destructive">{errors.join(" · ")}</p>}

      {view === "agenda" ? (
        <Card className="divide-y divide-border">
          {Array.from({ length: days }, (_, i) => addDays(from, i))
            .filter((d) => byDay.has(d))
            .map((d) => (
              <div key={d} className="grid gap-2 p-3 sm:grid-cols-[12rem_1fr]">
                <p className={cn("text-[13px] capitalize", d === today && "font-semibold text-brand")}>{formatDayLong(d)}</p>
                <div className="grid gap-1">
                  {byDay.get(d)!.map((it) => (
                    <EventChip key={it.id + d} item={it} projects={projects} />
                  ))}
                </div>
              </div>
            ))}
          {byDay.size === 0 && <p className="py-10 text-center text-sm text-muted-foreground">Nada en los próximos 30 días.</p>}
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="grid min-w-0 grid-cols-[repeat(7,minmax(0,1fr))] border-b border-border bg-muted/30 text-[11px] text-muted-foreground">
            {DOW.map((d) => (
              <div key={d} className="px-2 py-1.5">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-[repeat(7,minmax(0,1fr))]">
            {Array.from({ length: days }, (_, i) => addDays(from, i)).map((d) => {
              const list = byDay.get(d) ?? [];
              const outside = view === "mes" && d.slice(0, 7) !== anchor.slice(0, 7);
              return (
                <div
                  key={d}
                  className={cn(
                    "flex min-w-0 flex-col gap-1 overflow-hidden border-b border-r border-border p-1.5",
                    "min-h-28",
                    weekdayMon(d) === 6 && "border-r-0",
                    outside && "bg-muted/20 opacity-60",
                  )}
                >
                  <span className={cn("mb-0.5 w-fit rounded-full px-1.5 text-xs tabular-nums", d === today && "bg-brand font-semibold text-black")}>
                    {Number(d.slice(8))}
                  </span>
                  {(view === "mes" ? list.slice(0, 4) : list).map((it) => (
                    <EventChip key={it.id} item={it} compact={view === "mes"} projects={projects} />
                  ))}
                  {view === "mes" && list.length > 4 && (
                    <Link href={link(d, "agenda")} className="px-1 text-[10px] text-muted-foreground">
                      +{list.length - 4} más
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}
      </>
      )}
    </>
  );
}

function ViewTabs({ view, link }: { view: string; link: (v: string) => string }) {
  return (
    <div className="flex rounded-md border border-border p-0.5">
      {(["semana", "mes", "agenda"] as const).map((v) => (
        <Link key={v} href={link(v)} className={cn("rounded px-2.5 py-1 text-xs capitalize", view === v ? "bg-accent font-medium" : "text-muted-foreground")}>
          {v}
        </Link>
      ))}
    </div>
  );
}
