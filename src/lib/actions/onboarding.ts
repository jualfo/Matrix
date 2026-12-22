"use server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";

/** Marca el recorrido de bienvenida como visto (terminado o saltado). */
export async function finishOnboarding() {
  const { user } = await authorize();
  await db().update(schema.users).set({ onboardedAt: new Date() }).where(eq(schema.users.id, user.id));
  return { ok: true };
}
