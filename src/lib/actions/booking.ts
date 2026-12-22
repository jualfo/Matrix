"use server";
import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { and, eq, gte, ne } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { raiseAlert } from "@/lib/alerts";
import { newId } from "@/lib/crypto";
import { env } from "@/lib/env";
import { slugify } from "@/lib/utils";
import { createGoogleEvent, deleteGoogleEvent } from "@/lib/calendar";
import { sendMail } from "@/lib/mail";
import { isFree } from "@/lib/booking/slots";
import { toActionError, type ActionState } from "./result";
import { brandedEmail } from "@/lib/mail/branded";

const hhmm = z.string().regex(/^\d{2}:\d{2}$/);
const typeInput = z.object({
  name: z.string().trim().min(1, "Ponle un nombre").max(120),
  slug: z.string().trim().max(80).optional(),
  description: z.string().max(2000).optional().transform((v) => v || null),
  durationMin: z.coerce.number().int().min(10).max(480),
  bufferMin: z.coerce.number().int().min(0).max(120),
  minNoticeHours: z.coerce.number().int().min(0).max(720),
  maxDaysAhead: z.coerce.number().int().min(1).max(180),
  location: z.string().trim().max(255).optional().transform((v) => v || null),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).default("#22c55e"),
  integrationId: z.string().max(26).optional().transform((v) => v || null),
  availability: z
    .string()
    .transform((v) => JSON.parse(v) as unknown)
    .pipe(z.array(z.object({ day: z.number().int().min(0).max(6), start: hhmm, end: hhmm }).refine((w) => w.start < w.end, "Una franja termina antes de empezar")).min(1, "Añade al menos una franja")),
});

export async function saveBookingType(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize();
    const input = typeInput.parse(Object.fromEntries(form));
    const id = String(form.get("id") ?? "");
    const slug = slugify(input.slug || input.name).slice(0, 80) || "cita";
    const [dup] = await db()
      .select({ id: schema.bookingTypes.id })
      .from(schema.bookingTypes)
      .where(id ? and(eq(schema.bookingTypes.slug, slug), ne(schema.bookingTypes.id, id)) : eq(schema.bookingTypes.slug, slug))
      .limit(1);
    if (dup) return { error: "Ya hay un tipo de cita con esa dirección." };
    const values = { ...input, slug };
    if (id) await db().update(schema.bookingTypes).set(values).where(and(eq(schema.bookingTypes.id, id), eq(schema.bookingTypes.ownerId, user.id)));
    else await db().insert(schema.bookingTypes).values({ id: newId(), ...values, ownerId: user.id });
    revalidatePath("/reservas", "layout");
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

export async function toggleBookingType(form: FormData) {
  const { user } = await authorize();
  const id = z.string().parse(form.get("id"));
  const [t] = await db().select().from(schema.bookingTypes).where(and(eq(schema.bookingTypes.id, id), eq(schema.bookingTypes.ownerId, user.id))).limit(1);
  if (!t) return;
  await db().update(schema.bookingTypes).set({ active: !t.active }).where(eq(schema.bookingTypes.id, id));
  revalidatePath("/reservas", "layout");
}

const fmt = (d: Date) => d.toLocaleString("es-DO", { timeZone: "America/Santo_Domingo", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });

export type BookState = { error?: string; ok?: boolean; when?: string } | undefined;

const bookInput = z.object({
  slug: z.string().max(80),
  start: z.string().datetime(),
  name: z.string().trim().min(2, "Escribe tu nombre").max(120),
  email: z.string().trim().toLowerCase().email("Correo no válido").max(255),
  phone: z.string().trim().max(40).optional().transform((v) => v || null),
  notes: z.string().trim().max(2000).optional().transform((v) => v || null),
  website: z.string().max(0, "").optional(),
});

/** Reserva pública (sin sesión). */
export async function bookSlot(_prev: BookState, form: FormData): Promise<BookState> {
  try {
    const input = bookInput.parse(Object.fromEntries(form));
    const d = db();
    const [type] = await d.select().from(schema.bookingTypes).where(and(eq(schema.bookingTypes.slug, input.slug), eq(schema.bookingTypes.active, true))).limit(1);
    if (!type) return { error: "Este enlace de reservas ya no está disponible." };
    const recent = await d
      .select({ id: schema.bookings.id })
      .from(schema.bookings)
      .where(and(eq(schema.bookings.email, input.email), gte(schema.bookings.createdAt, new Date(Date.now() - 3600000))));
    if (recent.length >= 3) return { error: "Has hecho varias reservas seguidas. Inténtalo más tarde." };
    const start = new Date(input.start);
    if (!(await isFree(type, start))) return { error: "Ese horario se acaba de ocupar. Elige otro." };
    const end = new Date(start.getTime() + type.durationMin * 60000);
    const id = newId();
    const cancelToken = randomBytes(18).toString("base64url");
    const cancelUrl = `${env().APP_URL}/r/cancelar/${cancelToken}`;
    let googleEventId: string | null = null;
    if (type.integrationId) {
      googleEventId = await createGoogleEvent(type.integrationId, {
        title: `${type.name} · ${input.name}`,
        start: start.toISOString(),
        end: end.toISOString(),
        allDay: false,
        location: type.location ?? undefined,
        description: [`Reservado desde Matrix por ${input.name} <${input.email}>`, input.phone && `Tel: ${input.phone}`, input.notes && `\n${input.notes}`, `\nCancelar: ${cancelUrl}`].filter(Boolean).join("\n"),
        attendees: [input.email],
      }).catch(() => null);
    }
    if (!googleEventId) {
      await d.insert(schema.events).values({ id: newId(), ownerId: type.ownerId, title: `${type.name} · ${input.name}`, startsAt: start, endsAt: end, location: type.location, notes: `${input.email}${input.phone ? ` · ${input.phone}` : ""}\n${input.notes ?? ""}` });
    }
    await d.insert(schema.bookings).values({ id, typeId: type.id, name: input.name, email: input.email, phone: input.phone, notes: input.notes, startsAt: start, endsAt: end, cancelToken, googleEventId });
    const when = fmt(start);
    await sendMail(type.ownerId, {
      to: input.email,
      subject: `Cita confirmada: ${type.name}`,
      ...(await brandedEmail({
        preheader: `${type.name} · ${when}`,
        eyebrow: "Cita confirmada",
        illustration: "cita",
        meta: ["Duración", `${type.durationMin} min`],
        title: type.name,
        blocks: [
          { kind: "p", text: `Hola ${input.name.split(" ")[0]}, tu cita quedó confirmada. Te esperamos.` },
          { kind: "details", rows: [["Fecha y hora", `${when} (hora de Santo Domingo)`], ["Duración", `${type.durationMin} minutos`], ...(type.location ? ([["Lugar", type.location]] as [string, string][]) : [])] },
          { kind: "note", text: "¿No puedes asistir? Cancélala para liberar el espacio:" },
          { kind: "button", label: "Cancelar la cita", href: cancelUrl },
        ],
        signoff: "Gracias por reservar.",
      })),
    }).catch(() => null);
    await raiseAlert({ severity: "info", title: `Nueva cita: ${input.name}`, body: `${type.name} · ${when}`, href: "/reservas", event: "booking.new" });
    await recordActivity({ actorId: type.ownerId, verb: "booking.created", entityType: "booking", entityId: id, summary: `${input.name} reservó «${type.name}» para el ${when}` });
    revalidatePath("/reservas");
    return { ok: true, when };
  } catch (err) {
    return toActionError(err);
  }
}

async function cancel(b: typeof schema.bookings.$inferSelect, by: string) {
  const [type] = await db().select().from(schema.bookingTypes).where(eq(schema.bookingTypes.id, b.typeId)).limit(1);
  await db().update(schema.bookings).set({ status: "cancelled" }).where(eq(schema.bookings.id, b.id));
  if (type?.integrationId && b.googleEventId) await deleteGoogleEvent(type.integrationId, b.googleEventId).catch(() => null);
  if (type) await recordActivity({ actorId: type.ownerId, verb: "booking.cancelled", entityType: "booking", entityId: b.id, summary: `${by} canceló la cita de ${b.name} (${fmt(b.startsAt)})` });
  return type;
}

export async function cancelByToken(form: FormData) {
  const token = z.string().min(10).max(40).parse(form.get("token"));
  const [b] = await db().select().from(schema.bookings).where(eq(schema.bookings.cancelToken, token)).limit(1);
  if (!b || b.status === "cancelled") return;
  const type = await cancel(b, b.name);
  if (type) await raiseAlert({ severity: "info", title: `Cita cancelada: ${b.name}`, body: `${type.name} · ${fmt(b.startsAt)}`, href: "/reservas", event: "booking.cancelled" });
  revalidatePath(`/r/cancelar/${token}`);
}

export async function cancelBookingAdmin(form: FormData) {
  await authorize();
  const id = z.string().parse(form.get("id"));
  const [b] = await db().select().from(schema.bookings).where(eq(schema.bookings.id, id)).limit(1);
  if (!b || b.status === "cancelled") return;
  const type = await cancel(b, "Tú");
  if (type)
    await sendMail(type.ownerId, {
      to: b.email,
      subject: `Cita cancelada: ${type.name}`,
      ...(await brandedEmail({
        preheader: `Tu cita del ${fmt(b.startsAt)} fue cancelada.`,
        eyebrow: "Cita cancelada",
        illustration: "cita",
        title: type.name,
        blocks: [
          { kind: "p", text: `Hola ${b.name.split(" ")[0]}, tu cita del **${fmt(b.startsAt)}** fue cancelada. Disculpa las molestias.` },
          { kind: "button", label: "Reservar otra fecha", href: `${env().APP_URL}/r/${type.slug}` },
        ],
      })),
    }).catch(() => null);
  revalidatePath("/reservas");
}
