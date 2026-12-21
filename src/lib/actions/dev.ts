"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { newId } from "@/lib/crypto";
import { seal } from "@/lib/vault";
import { newApiKey } from "@/lib/dev/api-auth";
import { deliver, invalidateWebhookCache } from "@/lib/dev/webhooks";
import { toActionError } from "./result";
import { toApiKeyRow } from "@/lib/dev/api-key-rows";
import type { ApiKeyCreated } from "@/components/arc/blocks/api-keys/api-keys";

export type SecretState = { error?: string; ok?: boolean; secret?: string } | undefined;

const opt = (n: number) => z.string().trim().max(n).optional().transform((v) => v || null);

export async function createApiKey(_prev: SecretState, form: FormData): Promise<SecretState> {
  try {
    const { user } = await authorize("settings.workspace");
    const input = z
      .object({ name: z.string().trim().min(1, "Ponle un nombre").max(120), scope: z.enum(["read", "write"]), projectId: opt(26), days: z.coerce.number().int().min(0).max(3650).default(0) })
      .parse(Object.fromEntries(form));
    const k = newApiKey();
    await db()
      .insert(schema.apiKeys)
      .values({ id: newId(), userId: user.id, name: input.name, prefix: k.prefix, keyHash: k.hash, scope: input.scope, projectId: input.projectId, expiresAt: input.days ? new Date(Date.now() + input.days * 86400000) : null });
    await recordActivity({ actorId: user.id, verb: "api.key_created", entityType: "security", summary: `Creó la API key «${input.name}» (${input.scope === "write" ? "lectura y escritura" : "solo lectura"})` });
    revalidatePath("/desarrollo");
    return { ok: true, secret: k.raw };
  } catch (err) {
    return toActionError(err);
  }
}

const keyDraft = z.object({
  name: z.string().trim().min(1, "Ponle un nombre").max(120),
  scope: z.enum(["read", "write"]),
  projectId: z.string().max(26).nullable(),
  days: z.number().int().min(0).max(3650),
});

/** Versión del bloque de Arc: devuelve la fila ya lista para pintarla junto al secreto. */
export async function createApiKeyFromBlock(draft: z.input<typeof keyDraft>): Promise<ApiKeyCreated> {
  try {
    const { user } = await authorize("settings.workspace");
    const input = keyDraft.parse(draft);
    const projects = await db().select({ id: schema.projects.id, name: schema.projects.name }).from(schema.projects);
    if (input.projectId && !projects.some((p) => p.id === input.projectId)) return { error: "Ese proyecto ya no existe" };
    const k = newApiKey();
    const row = { id: newId(), userId: user.id, name: input.name, prefix: k.prefix, keyHash: k.hash, scope: input.scope, projectId: input.projectId, lastUsedAt: null, expiresAt: input.days ? new Date(Date.now() + input.days * 86400000) : null, createdAt: new Date() };
    await db().insert(schema.apiKeys).values(row);
    await recordActivity({ actorId: user.id, verb: "api.key_created", entityType: "security", summary: `Creó la API key «${input.name}» (${input.scope === "write" ? "lectura y escritura" : "solo lectura"})` });
    revalidatePath("/desarrollo");
    return { secret: k.raw, key: toApiKeyRow(row, user, projects) };
  } catch (err) {
    const e = toActionError(err);
    return { error: Object.values(e?.fieldErrors ?? {})[0] ?? e?.error ?? "No se pudo crear la llave" };
  }
}

export async function revokeApiKeyById(id: string) {
  const form = new FormData();
  form.set("id", id);
  await revokeApiKey(form);
}

export async function revokeApiKey(form: FormData) {
  const { user } = await authorize("settings.workspace");
  const id = z.string().parse(form.get("id"));
  const [k] = await db().select().from(schema.apiKeys).where(and(eq(schema.apiKeys.id, id), isNull(schema.apiKeys.revokedAt))).limit(1);
  if (!k) return;
  await db().update(schema.apiKeys).set({ revokedAt: new Date() }).where(eq(schema.apiKeys.id, id));
  await recordActivity({ actorId: user.id, verb: "api.key_revoked", entityType: "security", summary: `Revocó la API key «${k.name}»` });
  revalidatePath("/desarrollo");
}

const hookInput = z.object({
  name: z.string().trim().min(1).max(120),
  url: z.string().trim().url("URL no válida").refine((u) => u.startsWith("https://") || u.startsWith("http://"), "Debe ser http(s)"),
  events: z.string().transform((v) => v.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean)).pipe(z.array(z.string()).min(1, "Elige al menos un evento")),
  projectId: opt(26),
});

export async function createWebhook(_prev: SecretState, form: FormData): Promise<SecretState> {
  try {
    const { user } = await authorize("settings.workspace");
    const input = hookInput.parse({ ...Object.fromEntries(form), events: form.getAll("events").join(",") });
    const secret = `whsec_${randomBytes(24).toString("base64url")}`;
    await db().insert(schema.webhooks).values({ id: newId(), ...input, secret: seal(secret) });
    invalidateWebhookCache();
    await recordActivity({ actorId: user.id, verb: "webhook.created", entityType: "settings", summary: `Creó el webhook «${input.name}»` });
    revalidatePath("/desarrollo/webhooks");
    return { ok: true, secret };
  } catch (err) {
    return toActionError(err);
  }
}

export async function toggleWebhook(form: FormData) {
  await authorize("settings.workspace");
  const id = z.string().parse(form.get("id"));
  const [h] = await db().select().from(schema.webhooks).where(eq(schema.webhooks.id, id)).limit(1);
  if (!h) return;
  await db().update(schema.webhooks).set({ enabled: !h.enabled, failures: 0 }).where(eq(schema.webhooks.id, id));
  invalidateWebhookCache();
  revalidatePath("/desarrollo/webhooks", "layout");
}

export async function deleteWebhook(form: FormData) {
  const { user } = await authorize("settings.workspace");
  const id = z.string().parse(form.get("id"));
  await db().delete(schema.webhookDeliveries).where(eq(schema.webhookDeliveries.webhookId, id));
  await db().delete(schema.webhooks).where(eq(schema.webhooks.id, id));
  invalidateWebhookCache();
  await recordActivity({ actorId: user.id, verb: "webhook.deleted", entityType: "settings", summary: "Borró un webhook" });
  revalidatePath("/desarrollo/webhooks", "layout");
  redirect("/desarrollo/webhooks");
}

/** Envía un evento «ping» de prueba. */
export async function pingWebhook(form: FormData) {
  await authorize("settings.workspace");
  const id = z.string().parse(form.get("id"));
  const [res] = await db()
    .insert(schema.webhookDeliveries)
    .values({ webhookId: id, event: "ping", payload: { event: "ping", summary: "Prueba desde Matrix", at: new Date().toISOString() }, nextAttemptAt: null })
    .$returningId();
  await deliver(res.id);
  revalidatePath(`/desarrollo/webhooks/${id}`);
}

export async function redeliver(form: FormData) {
  await authorize("settings.workspace");
  const id = z.coerce.number().parse(form.get("id"));
  await db().update(schema.webhookDeliveries).set({ ok: false, attempts: 0 }).where(eq(schema.webhookDeliveries.id, id));
  await deliver(id);
  revalidatePath("/desarrollo/webhooks", "layout");
}

export async function createBin(form: FormData) {
  const { user } = await authorize("settings.workspace");
  const name = String(form.get("name") ?? "").trim().slice(0, 120) || "Receptor";
  const id = newId();
  await db().insert(schema.hookBins).values({ id, name, token: randomBytes(16).toString("hex"), createdBy: user.id });
  revalidatePath("/desarrollo/tester");
  redirect(`/desarrollo/tester/${id}`);
}

export async function updateBin(form: FormData) {
  await authorize("settings.workspace");
  const input = z.object({ id: z.string(), responseStatus: z.coerce.number().int().min(100).max(599), responseBody: z.string().max(20000).optional() }).parse(Object.fromEntries(form));
  await db().update(schema.hookBins).set({ responseStatus: input.responseStatus, responseBody: input.responseBody || null }).where(eq(schema.hookBins.id, input.id));
  revalidatePath(`/desarrollo/tester/${input.id}`);
}

export async function clearBin(form: FormData) {
  await authorize("settings.workspace");
  const id = z.string().parse(form.get("id"));
  await db().delete(schema.hookRequests).where(eq(schema.hookRequests.binId, id));
  revalidatePath(`/desarrollo/tester/${id}`);
}

export async function deleteBin(form: FormData) {
  await authorize("settings.workspace");
  const id = z.string().parse(form.get("id"));
  await db().delete(schema.hookRequests).where(eq(schema.hookRequests.binId, id));
  await db().delete(schema.hookBins).where(eq(schema.hookBins.id, id));
  revalidatePath("/desarrollo/tester");
  redirect("/desarrollo/tester");
}

const libInput = z.object({
  name: z.string().trim().min(1).max(120),
  category: opt(60),
  baseUrl: opt(300),
  docsUrl: opt(300),
  dashboardUrl: opt(300),
  authType: opt(40),
  vaultItemId: opt(26),
  projectId: opt(26),
  notes: opt(4000),
});

export async function saveLibraryEntry(_prev: SecretState, form: FormData): Promise<SecretState> {
  try {
    await authorize("settings.workspace");
    const id = String(form.get("id") ?? "");
    const input = libInput.parse(Object.fromEntries(form));
    if (id) await db().update(schema.apiLibrary).set(input).where(eq(schema.apiLibrary.id, id));
    else await db().insert(schema.apiLibrary).values({ id: newId(), ...input });
    revalidatePath("/desarrollo/librerias");
    revalidatePath("/proyectos", "layout");
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

export async function deleteLibraryEntry(form: FormData) {
  await authorize("settings.workspace");
  await db().delete(schema.apiLibrary).where(eq(schema.apiLibrary.id, z.string().parse(form.get("id"))));
  revalidatePath("/desarrollo/librerias");
}

/** Desconectar desde el bloque de Integraciones: solo las que Matrix sabe deshacer del todo. */
export async function disconnectIntegration(id: string) {
  await authorize("settings.workspace");
  if (id === "spotify") return (await import("./music")).disconnectSpotify();
  if (id === "godaddy") return (await import("./dns")).disconnectGodaddy();
  if (id === "home-assistant") return (await import("./ha")).disconnectHa();
  throw new Error("Esa integración se desconecta desde su propia página");
}
