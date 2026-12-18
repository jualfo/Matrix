import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { cancelByToken } from "@/lib/actions/booking";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cancelar cita", robots: { index: false } };

export default async function CancelBooking({ params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token;
  const [row] = await db()
    .select({ b: schema.bookings, t: schema.bookingTypes })
    .from(schema.bookings)
    .innerJoin(schema.bookingTypes, eq(schema.bookings.typeId, schema.bookingTypes.id))
    .where(eq(schema.bookings.cancelToken, token))
    .limit(1);
  if (!row) notFound();
  const when = row.b.startsAt.toLocaleString("es-DO", { timeZone: "America/Santo_Domingo", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
  return (
    <main className="grid min-h-dvh place-items-center bg-background p-4">
      <div className="grid w-full max-w-md gap-3 rounded-2xl border border-border bg-card p-6 text-center">
        <h1 className="text-lg font-semibold">{row.t.name}</h1>
        <p className="text-sm text-muted-foreground first-letter:uppercase">{when}</p>
        {row.b.status === "cancelled" ? (
          <>
            <p className="text-sm">Esta cita está cancelada.</p>
            <a href={`/r/${row.t.slug}`} className="text-sm underline">
              Reservar otro horario
            </a>
          </>
        ) : row.b.startsAt < new Date() ? (
          <p className="text-sm text-muted-foreground">Esta cita ya pasó.</p>
        ) : (
          <form action={cancelByToken}>
            <input type="hidden" name="token" value={token} />
            <Button variant="destructive" className="w-full">
              Cancelar mi cita
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
