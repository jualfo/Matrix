"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { invalidateSession } from "@/lib/auth/session";
import { recordActivity } from "@/lib/activity";
import { toActionError, type ActionState } from "./result";

export async function updateProfile(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize();
    const { name, timezone } = z
      .object({ name: z.string().trim().min(2, "Escribe tu nombre").max(120), timezone: z.string().max(60).default("America/Santo_Domingo") })
      .parse(Object.fromEntries(form));
    const d = db();
    await d.update(schema.users).set({ name }).where(eq(schema.users.id, user.id));
    await d
      .insert(schema.settings)
      .values({ scope: "user", ownerId: user.id, key: "timezone", value: timezone })
      .onDuplicateKeyUpdate({ set: { value: timezone } });
    await recordActivity({ actorId: user.id, verb: "settings.profile", entityType: "settings", summary: "Actualizó su perfil" });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

export async function setTheme(theme: "dark" | "light") {
  await authorize();
  (await cookies()).set("matrix_theme", theme, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  revalidatePath("/", "layout");
}

export async function revokeSession(form: FormData) {
  const { user, session } = await authorize();
  const id = z.string().length(64).parse(form.get("id"));
  if (id === session.id) return;
  const [s] = await db()
    .select()
    .from(schema.sessions)
    .where(and(eq(schema.sessions.id, id), eq(schema.sessions.userId, user.id)))
    .limit(1);
  if (!s) return;
  await invalidateSession(id);
  await recordActivity({ actorId: user.id, verb: "session.revoked", entityType: "security", summary: "Cerró una sesión en otro dispositivo" });
  revalidatePath("/ajustes/sesiones");
}
