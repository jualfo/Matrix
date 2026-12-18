import { asc, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getProjectBySlug } from "@/lib/queries";
import { calendarItems, googleCalendarAccounts } from "@/lib/calendar";
import { addDays, dayOf, formatDayLong, localDayStartUtc, todayLocal } from "@/lib/dates";
import { Card } from "@/components/ui/card";
import { EventChip } from "@/components/calendar/event-chip";
import { NewEvent } from "@/components/calendar/new-event";

/** Próximos 60 días del proyecto: tareas con fecha, hitos, cobros y eventos. */
export default async function ProjectCalendar({ params }: { params: Promise<{ slug: string }> }) {
  const { user } = await requireUser();
  const p = await getProjectBySlug((await params).slug);
  const from = addDays(todayLocal(), -7);
  const [{ items }, calendars, projects] = await Promise.all([
    calendarItems(user.id, localDayStartUtc(from), localDayStartUtc(addDays(from, 67))),
    googleCalendarAccounts(user.id),
    db().select({ id: schema.projects.id, name: schema.projects.name }).from(schema.projects).where(ne(schema.projects.status, "archived")).orderBy(asc(schema.projects.name)),
  ]);
  const mine = items.filter((i) => i.href?.includes(`/proyectos/${p.slug}`) || (p.name && i.title.toLowerCase().includes(p.name.toLowerCase())));
  const byDay = new Map<string, typeof mine>();
  for (const it of mine) byDay.set(dayOf(it.start), [...(byDay.get(dayOf(it.start)) ?? []), it]);
  return (
    <div className="grid gap-3">
      <div className="flex justify-end">
        <NewEvent day={todayLocal()} calendars={calendars.map((c) => ({ id: c.id, account: c.account }))} projects={projects} projectId={p.id} />
      </div>
      <Card className="divide-y divide-border">
        {[...byDay.keys()].sort().map((d) => (
          <div key={d} className="grid gap-2 p-3 sm:grid-cols-[12rem_1fr]">
            <p className="text-[13px] capitalize">{formatDayLong(d)}</p>
            <div className="grid gap-1">
              {byDay.get(d)!.map((it) => (
                <EventChip key={it.id} item={it} projects={projects} />
              ))}
            </div>
          </div>
        ))}
        {!byDay.size && <p className="py-10 text-center text-sm text-muted-foreground">Nada agendado. Pon fechas a las tareas o hitos, o crea un evento.</p>}
      </Card>
    </div>
  );
}
