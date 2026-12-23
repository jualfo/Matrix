import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { freeSlots } from "@/lib/booking/slots";
import { todayLocal } from "@/lib/dates";
import { bookSlot } from "@/lib/actions/booking";

/**
 * API pública de un enlace de Reservas (/r/<slug>/api), para formularios externos
 * como juliojimenezdev.com. Expone lo mismo que la página pública /r/<slug>:
 * GET  → datos del tipo de cita y huecos libres.
 * POST → reserva un hueco (JSON con start, name, email, phone, notes, website).
 * La reserva pasa por bookSlot: mismas validaciones, límites, correo y alertas.
 */
export const dynamic = "force-dynamic";

async function activeType(slug: string) {
  const [type] = await db()
    .select()
    .from(schema.bookingTypes)
    .where(and(eq(schema.bookingTypes.slug, slug), eq(schema.bookingTypes.active, true)))
    .limit(1);
  return type ?? null;
}

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const type = await activeType((await params).slug);
  if (!type) return NextResponse.json({ error: "Este enlace de reservas no está disponible." }, { status: 404 });
  try {
    const slots = await freeSlots(type);
    return NextResponse.json(
      { name: type.name, description: type.description, durationMin: type.durationMin, location: type.location, timezone: "America/Santo_Domingo", today: todayLocal(), slots },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    console.error("[reservas] api disponibilidad", e);
    return NextResponse.json({ error: "No se pudo cargar la disponibilidad. Inténtalo de nuevo en unos minutos." }, { status: 503 });
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Solicitud no válida." }, { status: 400 });
  }
  const form = new FormData();
  form.set("slug", slug);
  for (const k of ["start", "name", "email", "phone", "notes", "website"]) {
    const v = body[k];
    if (typeof v === "string") form.set(k, v);
  }
  const result = await bookSlot(undefined, form);
  return NextResponse.json(result ?? { error: "Algo salió mal." }, { status: result?.ok ? 201 : 422 });
}
