"use server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize, authorizeStepUp, AuthError } from "@/lib/auth";
import { markTwoFactorVerified } from "@/lib/auth/session";
import { recordActivity } from "@/lib/activity";
import { newId } from "@/lib/crypto";
import { keyFromBase64, verifyTotp } from "@/lib/totp";
import { open, seal } from "@/lib/vault";
import { VAULT_KINDS } from "@/db/schema";
import { toActionError, type ActionState } from "./result";

const KIND_LABELS: Record<string, string> = {
  password: "contraseña",
  api_key: "API key",
  ssh_key: "llave SSH",
  server: "acceso a servidor",
  note: "nota segura",
};

const itemInput = z.object({
  kind: z.enum(VAULT_KINDS),
  name: z.string().trim().min(1, "Ponle un nombre").max(160),
  username: z.string().trim().max(255).optional().transform((v) => v || null),
  url: z.string().trim().max(500).optional().transform((v) => v || null),
  secret: z.string().min(1, "El secreto no puede estar vacío").max(20000),
  notes: z.string().max(8000).optional().transform((v) => v || null),
  projectId: z.string().optional().transform((v) => v || null),
  tags: z
    .string()
    .optional()
    .transform((v) => (v ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 10)),
});

export async function createVaultItem(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize("vault.use");
    const input = itemInput.parse(Object.fromEntries(form));
    const id = newId();
    await db()
      .insert(schema.vaultItems)
      .values({
        id,
        ownerId: user.id,
        projectId: input.projectId,
        kind: input.kind,
        name: input.name,
        username: input.username,
        url: input.url,
        secret: seal(input.secret),
        notes: input.notes ? seal(input.notes) : null,
        tags: input.tags,
      });
    await recordActivity({
      actorId: user.id,
      verb: "vault.created",
      entityType: "vault",
      entityId: id,
      projectId: input.projectId,
      summary: `Guardó ${KIND_LABELS[input.kind]} «${input.name}»`,
    });
    revalidatePath("/vault");
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

export type RevealResult = { secret: string; notes: string | null } | { stepUp: true } | { error: string };

/** Muestra un secreto. Exige un 2FA de los últimos 15 minutos y lo deja registrado. */
export async function revealVaultItem(id: string): Promise<RevealResult> {
  try {
    const { user } = await authorizeStepUp("vault.use");
    const d = db();
    const [item] = await d
      .select()
      .from(schema.vaultItems)
      .where(and(eq(schema.vaultItems.id, id), eq(schema.vaultItems.ownerId, user.id)))
      .limit(1);
    if (!item) return { error: "No encontrado." };
    await d.update(schema.vaultItems).set({ lastRevealedAt: new Date() }).where(eq(schema.vaultItems.id, id));
    await recordActivity({
      actorId: user.id,
      verb: "vault.revealed",
      entityType: "vault",
      entityId: id,
      projectId: item.projectId,
      summary: `Vio el secreto de «${item.name}»`,
    });
    return { secret: open(item.secret), notes: item.notes ? open(item.notes) : null };
  } catch (err) {
    if (err instanceof AuthError && err.code === "step_up") return { stepUp: true };
    if (err instanceof AuthError) return { error: err.message };
    console.error(err);
    return { error: "No se pudo descifrar." };
  }
}

/** Reautenticación en línea con el código 2FA (abre la ventana de 15 minutos). */
export async function confirmStepUp(code: string): Promise<{ ok: boolean; error?: string }> {
  const { user, session } = await authorize();
  if (!user.totpKey || !verifyTotp(keyFromBase64(open(user.totpKey)), code)) {
    await recordActivity({ actorId: user.id, verb: "stepup.failed", entityType: "security", summary: "Código incorrecto al confirmar una acción sensible" });
    return { ok: false, error: "Código incorrecto." };
  }
  await markTwoFactorVerified(session.id);
  return { ok: true };
}

export async function deleteVaultItem(form: FormData) {
  try {
    await removeOwnedItem(form);
    return { stepUp: false };
  } catch (err) {
    if (err instanceof AuthError && err.code === "step_up") return { stepUp: true };
    throw err;
  }
}

async function removeOwnedItem(form: FormData) {
  const { user } = await authorizeStepUp("vault.use");
  const id = z.string().parse(form.get("id"));
  const d = db();
  const [item] = await d
    .select()
    .from(schema.vaultItems)
    .where(and(eq(schema.vaultItems.id, id), eq(schema.vaultItems.ownerId, user.id)))
    .limit(1);
  if (!item) return;
  await d.delete(schema.vaultItems).where(eq(schema.vaultItems.id, id));
  await recordActivity({ actorId: user.id, verb: "vault.deleted", entityType: "vault", entityId: id, summary: `Eliminó «${item.name}» del Vault` });
  revalidatePath("/vault");
}

export async function generatePasswordAction(length: number, symbols: boolean) {
  await authorize("vault.use");
  const { generatePassword } = await import("@/lib/crypto");
  return generatePassword(Math.min(Math.max(length, 8), 128), symbols);
}
