import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { freeSlots } from "@/lib/booking/slots";
import { todayLocal } from "@/lib/dates";
import { BookingPicker } from "@/components/booking/picker";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const [t] = await db().select({ name: schema.bookingTypes.name }).from(schema.bookingTypes).where(eq(schema.bookingTypes.slug, (await params).slug)).limit(1);
  return { title: t ? `Reservar: ${t.name}` : "Reservas", robots: { index: false } };
}

export default async function PublicBooking({ params }: { params: Promise<{ slug: string }> }) {
  const [type] = await db()
    .select()
    .from(schema.bookingTypes)
    .where(and(eq(schema.bookingTypes.slug, (await params).slug), eq(schema.bookingTypes.active, true)))
    .limit(1);
  if (!type) notFound();
  let slots: Record<string, string[]> = {};
  let error: string | null = null;
  try {
    slots = await freeSlots(type);
  } catch (e) {
    // Página pública: el detalle (calendario, credenciales, servidor) va al registro, no a la visita.
    console.error("[reservas] disponibilidad", e);
    error = "No se pudo cargar la disponibilidad. Inténtalo de nuevo en unos minutos.";
  }
  return (
    <main className="grid min-h-dvh place-items-center bg-background p-4">
      <div className="w-full max-w-4xl rounded-2xl border border-border bg-card p-6 shadow-xl">
        {error ? <p className="text-sm text-destructive">{error}</p> : <BookingPicker slug={type.slug} name={type.name} description={type.description} duration={type.durationMin} location={type.location} meet={type.meet && !!type.integrationId} color={type.color} slots={slots} today={todayLocal()} />}
      </div>
    </main>
  );
}
