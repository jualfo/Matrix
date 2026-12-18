"use server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { newId } from "@/lib/crypto";
import { createGoogleEvent } from "@/lib/calendar";
import { toActionError, type ActionState } from "./result";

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
    const startsAt = localToDate(input.day, allDay ? undefined : input.start);
    let endsAt = allDay ? localToDate(input.day, "23:59") : localToDate(input.day, input.end || input.start);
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
        end: allDay ? new Date(startsAt.getTime() + 86400000).toISOString().slice(0, 10) : endsAt.toISOString(),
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
