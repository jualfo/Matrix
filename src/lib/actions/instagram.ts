"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { accountName } from "@/lib/instagram/client";
import { secrets, setEnabled } from "@/lib/instagram/config";
import { toActionError, type ActionState } from "./result";

/** Enciende o apaga el agente de Instagram. Encendido, responde solo a personas reales. */
export async function setInstagramAgent(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize("settings.workspace");
    const on = form.get("enabled") === "true";
    if (on) {
      const s = await secrets();
      if (!s.token || !s.appSecret) return { error: "Faltan claves: guarda IG_ACCESS_TOKEN y META_APP_SECRET en las variables, con el entorno de producción." };
    }
    await setEnabled(on);
    await recordActivity({ actorId: user.id, verb: "instagram.toggled", entityType: "instagram", summary: `${on ? "Encendió" : "Apagó"} el agente de Instagram` });
    revalidatePath("/instagram");
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

/** Comprueba que el token de Instagram funciona. No envía nada. */
export async function testInstagram(): Promise<{ ok: boolean; message: string }> {
  await authorize("settings.workspace");
  try {
    return { ok: true, message: `Conectado a @${await accountName()}` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "No se pudo conectar" };
  }
}

/** Aparta al agente de una conversación: desde ahí la lleva Julio. */
export async function takeOverInstagram(form: FormData) {
  const { user } = await authorize("settings.workspace");
  const id = z.string().min(1).max(64).parse(form.get("id"));
  await db().update(schema.igContacts).set({ step: "human", retries: 0 }).where(eq(schema.igContacts.id, id));
  await recordActivity({ actorId: user.id, verb: "instagram.takeover", entityType: "instagram", entityId: id.slice(0, 26), summary: "Tomó una conversación de Instagram" });
  revalidatePath("/instagram");
}

/** Borra a una persona y toda su conversación (p. ej. si pide eliminar sus datos). */
export async function deleteInstagramContact(form: FormData) {
  const { user } = await authorize("settings.workspace");
  const id = z.string().min(1).max(64).parse(form.get("id"));
  await db().delete(schema.igMessages).where(eq(schema.igMessages.contactId, id));
  await db().delete(schema.igContacts).where(eq(schema.igContacts.id, id));
  await recordActivity({ actorId: user.id, verb: "instagram.deleted", entityType: "instagram", summary: "Borró un contacto de Instagram y su conversación" });
  revalidatePath("/instagram");
  redirect("/instagram");
}
