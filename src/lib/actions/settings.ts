"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { invalidateOtherSessions, invalidateSession } from "@/lib/auth/session";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/auth/password";
import { recordActivity } from "@/lib/activity";
import { toActionError, type ActionState } from "./result";
import { readPanel, savePanel } from "./panel";
import { saveBillingSettings } from "@/lib/billing/settings";
import { toPatch, type FlatValues } from "@/lib/settings-center";
import { ALERT_EVENTS, alertRoutingSchema } from "@/lib/alert-routing";
import { saveAlertRouting } from "@/lib/alerts";

export async function setTheme(theme: "dark" | "light") {
  await authorize();
  (await cookies()).set("matrix_theme", theme, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  revalidatePath("/", "layout");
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

// ─── Seguridad: contraseña y sesiones (bloque Arc «Security settings») ──
export type PasswordResult = { ok: true; signedOut: number } | { error: string; field: "current" | "new" };

/** Crea o cambia la contraseña. Si ya hay una, exige la actual. Opcionalmente cierra las demás sesiones. */
export async function changePassword(current: string, next: string, signOutOthers: boolean): Promise<PasswordResult> {
  const { user, session } = await authorize();
  const [row] = await db().select({ hash: schema.users.passwordHash }).from(schema.users).where(eq(schema.users.id, user.id)).limit(1);
  if (row?.hash && !(await verifyPassword(String(current), row.hash))) {
    await recordActivity({ actorId: user.id, verb: "password.change_denied", entityType: "security", summary: "Intento de cambiar la contraseña con la actual incorrecta" });
    return { error: "La contraseña actual no es correcta.", field: "current" };
  }
  const problem = passwordProblem(String(next), user.email);
  if (problem) return { error: problem, field: "new" };
  if (row?.hash && (await verifyPassword(String(next), row.hash))) return { error: "Usa una contraseña distinta de la actual.", field: "new" };
  await db().update(schema.users).set({ passwordHash: await hashPassword(String(next)), failedLogins: 0, lockedUntil: null }).where(eq(schema.users.id, user.id));
  let signedOut = 0;
  if (signOutOthers) {
    const others = await db().select({ id: schema.sessions.id }).from(schema.sessions).where(and(eq(schema.sessions.userId, user.id), ne(schema.sessions.id, session.id)));
    signedOut = others.length;
    await invalidateOtherSessions(user.id, session.id);
  }
  await recordActivity({
    actorId: user.id,
    verb: row?.hash ? "password.changed" : "password.created",
    entityType: "security",
    summary: row?.hash ? "Cambió su contraseña" : "Creó una contraseña para entrar con correo",
  });
  revalidatePath("/ajustes");
  return { ok: true, signedOut };
}

/** Cierra una sesión propia que no sea la actual. */
export async function revokeSessionById(id: string) {
  const { user, session } = await authorize();
  const sid = z.string().length(64).parse(id);
  if (sid === session.id) return;
  const [s] = await db().select().from(schema.sessions).where(and(eq(schema.sessions.id, sid), eq(schema.sessions.userId, user.id))).limit(1);
  if (!s) return;
  await invalidateSession(sid);
  await recordActivity({ actorId: user.id, verb: "session.revoked", entityType: "security", summary: "Cerró una sesión en otro dispositivo" });
  revalidatePath("/ajustes");
}

// ─── Notificaciones: canales por evento (bloque Arc «Notification preferences») ──
export async function saveNotificationRouting(input: { routing: Record<string, Record<string, boolean>>; muted: string[] }) {
  const { user } = await authorize("settings.workspace");
  const value = alertRoutingSchema.parse({
    routing: Object.fromEntries(ALERT_EVENTS.map((e) => [e, { inApp: !!input.routing[e]?.inApp, email: !!input.routing[e]?.email, webhook: !!input.routing[e]?.webhook }])),
    muted: input.muted.filter((e) => (ALERT_EVENTS as readonly string[]).includes(e)),
  });
  await saveAlertRouting(value);
  await recordActivity({ actorId: user.id, verb: "settings.alerts", entityType: "settings", summary: "Cambió por dónde llegan las alertas" });
  revalidatePath("/ajustes");
}
