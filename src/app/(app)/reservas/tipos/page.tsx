import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { toggleBookingType } from "@/lib/actions/booking";
import { googleCalendarAccounts } from "@/lib/calendar";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BookingTypeForm } from "@/components/booking/type-form";

export const metadata = { title: "Tipos de cita" };

export default async function BookingTypesPage() {
  const { user } = await requireUser();
  const [types, cals] = await Promise.all([db().select().from(schema.bookingTypes).where(eq(schema.bookingTypes.ownerId, user.id)).orderBy(asc(schema.bookingTypes.name)), googleCalendarAccounts(user.id)]);
  const calendars = cals.map((c) => ({ id: c.id, account: c.account }));
  return (
    <>
      <PageHeader title="Tipos de cita" />
      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Nuevo tipo de cita</CardTitle>
          </CardHeader>
          <CardContent>
            <BookingTypeForm calendars={calendars} />
          </CardContent>
        </Card>
        {types.map((t) => (
          <Card key={t.id}>
            <details>
              <summary className="flex flex-wrap cursor-pointer list-none items-center gap-3 p-4 text-[13px]">
                <span className="size-3 rounded-full" style={{ background: t.color }} />
                <span className="font-medium">{t.name}</span>
                <code className="font-mono text-xs text-muted-foreground">/r/{t.slug}</code>
                <span className="text-xs text-muted-foreground">{t.durationMin} min</span>
                <Badge tone={t.active ? "success" : "neutral"}>{t.active ? "Activo" : "Pausado"}</Badge>
                <form action={toggleBookingType} className="ml-auto">
                  <input type="hidden" name="id" value={t.id} />
                  <Button size="sm" variant="ghost">
                    {t.active ? "Pausar" : "Activar"}
                  </Button>
                </form>
              </summary>
              <div className="border-t border-border p-4">
                <BookingTypeForm type={t} calendars={calendars} />
              </div>
            </details>
          </Card>
        ))}
      </div>
    </>
  );
}
