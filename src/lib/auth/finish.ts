import "server-only";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema } from "@/db";
import { env } from "@/lib/env";
import { createSession } from "./session";
import { recordActivity } from "@/lib/activity";

export function loginErrorRedirect(code: string) {
  return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(code)}`, env().APP_URL));
}

/** Crea la sesión y manda al usuario a configurar o verificar su 2FA. */
export async function finishLogin(userId: string, provider: string) {
  await createSession(userId);
  const [user] = await db().select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  await recordActivity({
    actorId: userId,
    verb: "login.success",
    entityType: "auth",
    summary: `Inicio de sesión con ${provider === "google" ? "Google" : provider === "github" ? "GitHub" : "correo y contraseña"}`,
  });
  const next = user?.totpEnabled ? "/2fa" : "/2fa/configurar";
  return NextResponse.redirect(new URL(next, env().APP_URL));
}
