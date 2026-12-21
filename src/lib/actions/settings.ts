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
import { readPanel, savePanel } from "./panel";
import { saveBillingSettings } from "@/lib/billing/settings";
import { toPatch, type FlatValues } from "@/lib/settings-center";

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

// ─── Centro de ajustes (paleta Arc «Settings command») ───────────
export async function saveSettingsCenter(values: FlatValues, changedIds: string[]): Promise<ActionState> {
  try {
    const { user } = await authorize();
    const ids = z.array(z.string().max(60)).max(60).parse(changedIds);
    const panel = ids.some((id) => id === "accent" || id === "density" || id === "font" || id.startsWith("widget.")) ? await readPanel() : undefined;
    const patch = toPatch(values, ids, panel);
    if (patch.billing) await authorize("billing.ecf");
    const d = db();
    if (patch.profile?.name) await d.update(schema.users).set({ name: patch.profile.name }).where(eq(schema.users.id, user.id));
    if (patch.profile?.timezone)
      await d
        .insert(schema.settings)
        .values({ scope: "user", ownerId: user.id, key: "timezone", value: patch.profile.timezone })
        .onDuplicateKeyUpdate({ set: { value: patch.profile.timezone } });
    if (patch.theme) (await cookies()).set("matrix_theme", patch.theme, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    if (patch.panel) await savePanel(patch.panel);
    if (patch.billing) await saveBillingSettings(patch.billing);
    await recordActivity({
      actorId: user.id,
      verb: "settings.updated",
      entityType: "settings",
      summary: `Cambió ${ids.length === 1 ? "un ajuste" : `${ids.length} ajustes`}`,
      meta: { ids },
    });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}
