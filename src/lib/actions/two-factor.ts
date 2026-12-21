"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/auth";
import { markTwoFactorVerified, invalidateOtherSessions } from "@/lib/auth/session";
import { hashBackupCode, keyFromBase64, keyToBase64, newBackupCodes, newTotpKey, totpManualKey, verifyTotp } from "@/lib/totp";
import { open, seal } from "@/lib/vault";
import { newId } from "@/lib/crypto";
import { recordActivity } from "@/lib/activity";
import { isProduction } from "@/lib/env";

export type FormState = { error?: string; ok?: boolean; codes?: string[] } | undefined;

const PENDING_COOKIE = "matrix_totp_pending";

type PendingSetup = { key: string; codes: string[]; verified?: boolean };

async function readPending(): Promise<PendingSetup | null> {
  const raw = (await cookies()).get(PENDING_COOKIE)?.value;
  if (!raw) return null;
  try {
    const v = JSON.parse(open(raw)) as PendingSetup;
    return typeof v.key === "string" && Array.isArray(v.codes) ? v : null;
  } catch {
    return null;
  }
}

async function writePending(v: PendingSetup) {
  (await cookies()).set(PENDING_COOKIE, seal(JSON.stringify(v)), {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction(),
    path: "/",
    maxAge: 60 * 15,
  });
}

/**
 * Empieza la configuración del 2FA: crea una clave y diez códigos de respaldo, los guarda cifrados
 * en una cookie temporal (15 min) y devuelve la clave en base32 para el QR. Nada se activa todavía.
 */
export async function beginTotpSetup(): Promise<{ secret: string; codes: string[]; account: string } | { error: string }> {
  const s = await getSession();
  if (!s) return { error: "Tu sesión ha caducado." };
  if (s.user.totpEnabled && !s.session.twoFactorVerifiedAt) return { error: "Verifica primero tu código actual." };
  const key = newTotpKey();
  const codes = newBackupCodes();
  await writePending({ key: keyToBase64(key), codes });
  return { secret: totpManualKey(key).replace(/\s/g, ""), codes, account: s.user.email };
}

/** Comprueba el primer código contra la clave pendiente. No activa nada. */
export async function checkTotpSetupCode(code: string): Promise<boolean> {
  const s = await getSession();
  if (!s) redirect("/login");
  const pending = await readPending();
  if (!pending) throw new Error("La configuración caducó. Recarga la página.");
  if (!verifyTotp(keyFromBase64(pending.key), String(code))) return false;
  await writePending({ ...pending, verified: true });
  return true;
}

/** Activa el 2FA con la clave y los códigos pendientes, solo si el código ya se verificó. */
export async function enableTotpSetup(): Promise<{ ok: true } | { error: string }> {
  const s = await getSession();
  if (!s) redirect("/login");
  const pending = await readPending();
  if (!pending?.verified) return { error: "La configuración caducó. Recarga la página para generar un QR nuevo." };
  const d = db();
  await d.update(schema.users).set({ totpKey: seal(pending.key), totpEnabled: true }).where(eq(schema.users.id, s.user.id));
  await d.delete(schema.backupCodes).where(eq(schema.backupCodes.userId, s.user.id));
  await d.insert(schema.backupCodes).values(pending.codes.map((c) => ({ id: newId(), userId: s.user.id, codeHash: hashBackupCode(c) })));
  await markTwoFactorVerified(s.session.id);
  (await cookies()).delete(PENDING_COOKIE);
  await recordActivity({ actorId: s.user.id, verb: "2fa.enabled", entityType: "security", summary: "Verificación en dos pasos activada" });
  revalidatePath("/ajustes");
  return { ok: true };
}

/** Verificación tras el login (o paso de reautenticación para acciones sensibles). */
export async function verifyTwoFactor(_prev: FormState, form: FormData): Promise<FormState> {
  const s = await getSession();
  if (!s) redirect("/login");
  if (!s.user.totpEnabled || !s.user.totpKey) redirect("/2fa/configurar");
  const code = String(form.get("code") ?? "").trim();
  const next = safeNext(String(form.get("next") ?? "/"));

  let ok = false;
  if (/^\d{6}$/.test(code.replace(/\s/g, ""))) {
    ok = verifyTotp(keyFromBase64(open(s.user.totpKey)), code);
  } else if (code.length >= 8) {
    const hash = hashBackupCode(code);
    const d = db();
    const [match] = await d
      .select()
      .from(schema.backupCodes)
      .where(and(eq(schema.backupCodes.userId, s.user.id), eq(schema.backupCodes.codeHash, hash), isNull(schema.backupCodes.usedAt)))
      .limit(1);
    if (match) {
      await d.update(schema.backupCodes).set({ usedAt: new Date() }).where(eq(schema.backupCodes.id, match.id));
      await recordActivity({ actorId: s.user.id, verb: "2fa.backup_used", entityType: "security", summary: "Se usó un código de respaldo" });
      ok = true;
    }
  }
  if (!ok) {
    await recordActivity({ actorId: s.user.id, verb: "2fa.failed", entityType: "security", summary: "Código 2FA incorrecto" });
    return { error: "Código incorrecto." };
  }
  await markTwoFactorVerified(s.session.id);
  redirect(next);
}

/** Genera códigos de respaldo nuevos (invalida los anteriores). Requiere el código actual. */
export async function regenerateBackupCodes(_prev: FormState, form: FormData): Promise<FormState> {
  const s = await getSession();
  if (!s?.user.totpKey || !s.session.twoFactorVerifiedAt) redirect("/login");
  if (!verifyTotp(keyFromBase64(open(s.user.totpKey)), String(form.get("code") ?? ""))) return { error: "Código incorrecto." };
  const codes = newBackupCodes();
  const d = db();
  await d.delete(schema.backupCodes).where(eq(schema.backupCodes.userId, s.user.id));
  await d.insert(schema.backupCodes).values(codes.map((c) => ({ id: newId(), userId: s.user.id, codeHash: hashBackupCode(c) })));
  await recordActivity({ actorId: s.user.id, verb: "2fa.codes_regenerated", entityType: "security", summary: "Códigos de respaldo regenerados" });
  return { ok: true, codes };
}

/** Cierra todas las demás sesiones abiertas. */
export async function signOutOtherSessions() {
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt) redirect("/login");
  await invalidateOtherSessions(s.user.id, s.session.id);
  await recordActivity({ actorId: s.user.id, verb: "sessions.revoked", entityType: "security", summary: "Se cerraron las demás sesiones" });
  revalidatePath("/ajustes");
}

function safeNext(next: string) {
  return next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

