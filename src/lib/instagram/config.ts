import "server-only";
import { createHmac } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { env } from "@/lib/env";
import { open } from "@/lib/vault";

/** Cuenta juliojimenezdev en la app de Meta «Agente Julio Jimenez». */
export const IG_ID = "17841412338994423";
export const IG_USERNAME = "juliojimenezdev";

const KEY = { scope: "workspace" as const, ownerId: "workspace", key: "instagram.enabled" };

/** Apagado de fábrica: no guarda ni responde nada hasta que se enciende en Matrix › Instagram. */
export async function isEnabled(): Promise<boolean> {
  const [row] = await db()
    .select({ value: schema.settings.value })
    .from(schema.settings)
    .where(and(eq(schema.settings.scope, KEY.scope), eq(schema.settings.ownerId, KEY.ownerId), eq(schema.settings.key, KEY.key)))
    .limit(1);
  return row?.value === true;
}

export async function setEnabled(value: boolean) {
  await db().insert(schema.settings).values({ ...KEY, value }).onDuplicateKeyUpdate({ set: { value } });
}

/** Claves guardadas en las variables de Matrix (producción). Nunca salen del servidor. */
export async function secrets(): Promise<{ token: string | null; appSecret: string | null }> {
  const rows = await db()
    .select()
    .from(schema.envVariables)
    .where(inArray(schema.envVariables.key, ["IG_ACCESS_TOKEN", "META_APP_SECRET"]))
    .orderBy(desc(schema.envVariables.updatedAt));
  const get = (key: string) => {
    const r = rows.find((x) => x.key === key && x.environments.includes("production"));
    return r ? open(r.value).trim() || null : null;
  };
  return { token: get("IG_ACCESS_TOKEN"), appSecret: get("META_APP_SECRET") };
}

/** Token de verificación del webhook: sale de la clave maestra, así no hay otra clave que guardar. */
export function verifyToken(): string {
  return createHmac("sha256", env().MATRIX_MASTER_KEY).update("instagram-webhook-verify").digest("hex").slice(0, 40);
}
