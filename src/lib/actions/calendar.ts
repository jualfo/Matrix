"use server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { newId } from "@/lib/crypto";
import { calendarItems, createGoogleEvent, deleteGoogleEvent, updateGoogleEvent } from "@/lib/calendar";
import { toActionError, type ActionState } from "./result";
import { addDays } from "@/lib/dates";

/** "2026-12-18" + "09:30" en hora de Santo Domingo (UTC-4, sin horario de verano). */
function localToDate(day: string, time?: string) {
  return new Date(`${day}T${time || "00:00"}:00-04:00`);
}

export async function createEvent(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize();
    const input = z
      .object({
        title: z.string().trim().min(1, "Ponle un título").max(200),
        endDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elige el día"),
        start: z.string().optional(),
        end: z.string().optional(),
        allDay: z.string().optional(),
        location: z.string().max(255).optional(),
        notes: z.string().max(4000).optional(),
        projectId: z.string().optional(),
        target: z.string().default("matrix"),
      })
      .parse(Object.fromEntries(form));
    const allDay = input.allDay === "on" || !input.start;
    const endDay = input.endDay || input.day;
    if (endDay < input.day) return { error: "La fecha final debe ser igual o posterior a la inicial." };
    const startsAt = localToDate(input.day, allDay ? undefined : input.start);
    let endsAt = allDay ? localToDate(endDay, "23:59") : localToDate(endDay, input.end || input.start);
    if (endsAt <= startsAt) endsAt = new Date(startsAt.getTime() + 60 * 60 * 1000);

    if (input.target !== "matrix") {
      const [integ] = await db()
        .select()
        .from(schema.integrations)
        .where(and(eq(schema.integrations.id, input.target), eq(schema.integrations.userId, user.id)))
        .limit(1);
      if (!integ) return { error: "Calendario no encontrado." };
      await createGoogleEvent(integ.id, {
        title: input.title,
        start: allDay ? input.day : startsAt.toISOString(),
        end: allDay ? addDays(endDay, 1) : endsAt.toISOString(),
        allDay,
        location: input.location,
        description: input.notes,
      });
    } else {
      await db()
        .insert(schema.events)
        .values({
          id: newId(),
          ownerId: user.id,
          projectId: input.projectId || null,
          title: input.title,
          startsAt,
          endsAt,
          allDay,
          location: input.location || null,
          notes: input.notes || null,
        });
    }
    await recordActivity({ actorId: user.id, verb: "event.created", entityType: "settings", projectId: input.projectId || null, summary: `Agendó «${input.title}» para el ${input.day}` });
    revalidatePath("/calendario");
    return { ok: true };
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("Google")) return { error: err.message };
    return toActionError(err);
  }
}

export async function deleteEvent(form: FormData) {
  const { user } = await authorize();
  const id = z.string().parse(form.get("id"));
  await db().delete(schema.events).where(and(eq(schema.events.id, id), eq(schema.events.ownerId, user.id)));
  revalidatePath("/calendario");
}

/** Edita un evento de Matrix ("m:<id>") o de Google Calendar ("g:<integración>:<evento>"). */
export async function updateCalendarItem(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize();
    const input = z
      .object({
        itemId: z.string().min(3),
        title: z.string().trim().min(1, "Ponle un título").max(200),
        day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        endDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
        start: z.string().optional(),
        end: z.string().optional(),
        allDay: z.string().optional(),
        location: z.string().max(255).optional(),
        notes: z.string().max(4000).optional(),
        projectId: z.string().optional(),
      })
      .parse(Object.fromEntries(form));
    const allDay = input.allDay === "on" || !input.start;
    const endDay = input.endDay || input.day;
    if (endDay < input.day) return { error: "La fecha final debe ser igual o posterior a la inicial." };
    const startsAt = localToDate(input.day, allDay ? undefined : input.start);
    let endsAt = allDay ? localToDate(endDay, "23:59") : localToDate(endDay, input.end || input.start);
    if (endsAt <= startsAt) endsAt = new Date(startsAt.getTime() + 60 * 60 * 1000);

    const [kind, a] = input.itemId.split(":");
    if (kind === "m") {
      await db()
        .update(schema.events)
        .set({ title: input.title, startsAt, endsAt, allDay, location: input.location || null, notes: input.notes || null, projectId: input.projectId || null })
        .where(and(eq(schema.events.id, a), eq(schema.events.ownerId, user.id)));
    } else if (kind === "g") {
      const [integ] = await db()
        .select()
        .from(schema.integrations)
        .where(and(eq(schema.integrations.id, a), eq(schema.integrations.userId, user.id)))
        .limit(1);
      if (!integ) return { error: "Calendario no encontrado." };
      const gEnd = allDay ? addDays(endDay, 1) : endsAt.toISOString();
      await updateGoogleEvent(integ.id, input.itemId.slice(input.itemId.indexOf(":", 2) + 1), {
        title: input.title,
        start: allDay ? input.day : startsAt.toISOString(),
        end: gEnd,
        allDay,
        location: input.location,
        description: input.notes,
      });
    } else return { error: "Este elemento no se edita aquí." };
    await recordActivity({ actorId: user.id, verb: "event.updated", entityType: "settings", summary: `Editó el evento «${input.title}»` });
    revalidatePath("/calendario");
    revalidatePath("/proyectos", "layout");
    return { ok: true };
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("Google")) return { error: err.message };
    return toActionError(err);
  }
}

export async function deleteCalendarItem(itemId: string): Promise<{ error?: string }> {
  const { user } = await authorize();
  const [kind, a] = itemId.split(":");
  try {
    if (kind === "m") await db().delete(schema.events).where(and(eq(schema.events.id, a), eq(schema.events.ownerId, user.id)));
    else if (kind === "g") {
      const [integ] = await db()
        .select()
        .from(schema.integrations)
        .where(and(eq(schema.integrations.id, a), eq(schema.integrations.userId, user.id)))
        .limit(1);
      if (!integ) return { error: "Calendario no encontrado." };
      await deleteGoogleEvent(integ.id, itemId.slice(itemId.indexOf(":", 2) + 1));
    } else return { error: "Este elemento no se borra aquí." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Error" };
  }
  await recordActivity({ actorId: user.id, verb: "event.deleted", entityType: "settings", summary: "Borró un evento del calendario" });
  revalidatePath("/calendario");
  return {};
}

/* ----- Calendario semanal (bloque Pro «Week calendar») ----- */

const boardInput = z.object({
  /** Vacío al crear; "m:<id>" o "g:<integración>:<evento>" al editar. */
  itemId: z.string().optional(),
  /** "matrix" o "google:<integración>". */
  calendarId: z.string().min(1),
  title: z.string().trim().max(200),
  allDay: z.boolean(),
  /** Con allDay: días YYYY-MM-DD y el final exclusivo; si no, instantes ISO. */
  start: z.string().min(10),
  end: z.string().min(10),
  location: z.string().max(255).optional(),
  description: z.string().max(4000).optional(),
});
export type BoardEventInput = z.infer<typeof boardInput>;

async function ownGoogle(userId: string, integrationId: string) {
  const [integ] = await db()
    .select({ id: schema.integrations.id })
    .from(schema.integrations)
    .where(and(eq(schema.integrations.id, integrationId), eq(schema.integrations.userId, userId)))
    .limit(1);
  if (!integ) throw new Error("Calendario no encontrado.");
  return integ.id;
}

/** Los elementos del calendario entre dos días (YYYY-MM-DD, el final exclusivo). */
export async function loadCalendarRange(fromDay: string, toDay: string) {
  const { user } = await authorize();
  const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
  const from = day.parse(fromDay), to = day.parse(toDay);
  if (to <= from || addDays(from, 120) < to) throw new Error("Rango no válido.");
  return calendarItems(user.id, localToDate(from), localToDate(to));
}

/** Crea o guarda un evento movido, estirado, renombrado o pasado a otro calendario. Devuelve su id. */
export async function saveBoardEvent(raw: BoardEventInput): Promise<{ id: string } | { error: string }> {
  try {
    const { user } = await authorize();
    const input = boardInput.parse(raw);
    const title = input.title || "Sin título";
    const lastDay = input.allDay ? addDays(input.end.slice(0, 10), -1) : "";
    if (input.allDay && lastDay < input.start.slice(0, 10)) return { error: "La fecha final debe ser igual o posterior a la inicial." };
    const startsAt = input.allDay ? localToDate(input.start.slice(0, 10)) : new Date(input.start);
    const endsAt = input.allDay ? localToDate(lastDay, "23:59") : new Date(input.end);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) return { error: "Horario no válido." };
    const google = {
      title,
      start: input.allDay ? input.start.slice(0, 10) : startsAt.toISOString(),
      end: input.allDay ? input.end.slice(0, 10) : endsAt.toISOString(),
      allDay: input.allDay,
      location: input.location,
      description: input.description,
    };
    const [kind, a] = (input.itemId ?? "").split(":");
    const target = input.calendarId === "matrix" ? "matrix" : input.calendarId.startsWith("google:") ? input.calendarId.slice(7) : null;
    if (!target) return { error: "Este calendario es de solo lectura." };
    const sameCalendar = (kind === "m" && target === "matrix") || (kind === "g" && target === a);

    if (input.itemId && sameCalendar) {
      if (kind === "m") {
        await db()
          .update(schema.events)
          .set({ title, startsAt, endsAt, allDay: input.allDay, location: input.location || null, notes: input.description || null })
          .where(and(eq(schema.events.id, a), eq(schema.events.ownerId, user.id)));
      } else {
        await updateGoogleEvent(await ownGoogle(user.id, a), input.itemId.slice(input.itemId.indexOf(":", 2) + 1), google);
      }
      await recordActivity({ actorId: user.id, verb: "event.updated", entityType: "settings", summary: `Editó el evento «${title}»` });
      revalidatePath("/calendario");
      return { id: input.itemId };
    }

    // Nuevo, o pasado a otro calendario: se crea en el destino y, si existía, se borra del origen.
    let id: string;
    let projectId: string | null = null;
    if (kind === "m") {
      const [old] = await db().select({ projectId: schema.events.projectId }).from(schema.events).where(and(eq(schema.events.id, a), eq(schema.events.ownerId, user.id))).limit(1);
      projectId = old?.projectId ?? null;
    }
    if (target === "matrix") {
      const eventId = newId();
      await db().insert(schema.events).values({ id: eventId, ownerId: user.id, projectId, title, startsAt, endsAt, allDay: input.allDay, location: input.location || null, notes: input.description || null });
      id = `m:${eventId}`;
    } else {
      const integ = await ownGoogle(user.id, target);
      id = `g:${integ}:${await createGoogleEvent(integ, google)}`;
    }
    if (input.itemId && (kind === "m" || kind === "g")) {
      const removed = await deleteCalendarItem(input.itemId);
      if (removed.error) return { error: `Se creó la copia, pero no se pudo quitar el original: ${removed.error}` };
    }
    await recordActivity({ actorId: user.id, verb: input.itemId ? "event.updated" : "event.created", entityType: "settings", projectId, summary: input.itemId ? `Movió «${title}» a otro calendario` : `Agendó «${title}» para el ${input.start.slice(0, 10)}` });
    revalidatePath("/calendario");
    return { id };
  } catch (err) {
    if (err instanceof z.ZodError) return { error: "Datos no válidos." };
    return { error: err instanceof Error ? err.message : "No se pudo guardar." };
  }
}
