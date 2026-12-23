import Link from "next/link";
import { asc, desc, eq, gte } from "drizzle-orm";
import { CalendarClock } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { cancelBookingAdmin } from "@/lib/actions/booking";
import { env } from "@/lib/env";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty";

export const metadata = { title: "Reservas" };

const fmt = (d: Date) => d.toLocaleString("es-DO", { timeZone: "America/Santo_Domingo", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default async function BookingsPage() {
  await requireUser();
  const d = db();
  const [upcoming, past, types] = await Promise.all([
    d.select({ b: schema.bookings, t: schema.bookingTypes }).from(schema.bookings).innerJoin(schema.bookingTypes, eq(schema.bookings.typeId, schema.bookingTypes.id)).where(gte(schema.bookings.endsAt, new Date())).orderBy(asc(schema.bookings.startsAt)),
    d.select({ b: schema.bookings, t: schema.bookingTypes }).from(schema.bookings).innerJoin(schema.bookingTypes, eq(schema.bookings.typeId, schema.bookingTypes.id)).orderBy(desc(schema.bookings.startsAt)).limit(15),
    d.select().from(schema.bookingTypes).where(eq(schema.bookingTypes.active, true)),
  ]);
  const base = env().APP_URL;
  return (
    <>
      <PageHeader
        title="Reservas"
        description="Comparte tu enlace y tus clientes eligen un hueco libre de tu calendario."
        actions={
          <Button asChild>
            <Link href="/reservas/tipos">Tipos de cita</Link>
          </Button>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <Card>
          <CardHeader>
            <CardTitle>Próximas citas</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {upcoming.length === 0 ? (
              <EmptyState icon={CalendarClock} title="Sin citas próximas" />
            ) : (
              <div className="divide-y divide-border">
                {upcoming.map(({ b, t }) => (
                  <div key={b.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 text-[13px] ${b.status === "cancelled" ? "opacity-50" : ""}`}>
                    <span className="h-8 w-1 rounded-full" style={{ background: t.color }} />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {b.name} <span className="font-normal text-muted-foreground">· {t.name}</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        <span className="capitalize">{fmt(b.startsAt)}</span> · {b.email}
                        {b.phone && ` · ${b.phone}`}
                      </p>
                      {b.notes && <p className="mt-0.5 text-xs text-muted-foreground">{b.notes}</p>}
                      {b.meetUrl && b.status !== "cancelled" && (
                        <a href={b.meetUrl} target="_blank" rel="noreferrer" className="mt-0.5 inline-block text-xs text-primary underline">
                          Google Meet
                        </a>
                      )}
                    </div>
                    {b.status === "cancelled" ? (
                      <Badge tone="danger">Cancelada</Badge>
                    ) : (
                      <form action={cancelBookingAdmin}>
                        <input type="hidden" name="id" value={b.id} />
                        <Button size="sm" variant="ghost" className="text-destructive">
                          Cancelar
                        </Button>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        <div className="grid content-start gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Tus enlaces</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              {types.map((t) => (
                <div key={t.id} className="grid gap-0.5">
                  <span className="text-[13px] font-medium">{t.name}</span>
                  <a href={`/r/${t.slug}`} target="_blank" rel="noreferrer" className="truncate font-mono text-xs text-muted-foreground hover:underline">
                    {base}/r/{t.slug}
                  </a>
                </div>
              ))}
              {!types.length && (
                <Link href="/reservas/tipos" className="text-xs underline">
                  Crea tu primer tipo de cita
                </Link>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Historial</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-1.5">
              {past.map(({ b, t }) => (
                <div key={b.id} className="flex text-xs">
                  <span className="truncate">
                    {b.name} · {t.name}
                  </span>
                  <span className="ml-auto shrink-0 capitalize text-muted-foreground">{fmt(b.startsAt)}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
