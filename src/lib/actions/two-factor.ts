"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/auth";
import { markTwoFactorVerified, invalidateOtherSessions } from "@/lib/auth/session";
import QRCode from "qrcode";
import { hashBackupCode, keyFromBase64, keyToBase64, newBackupCodes, newTotpKey, totpManualKey, totpUri, verifyTotp } from "@/lib/totp";
import { open, seal } from "@/lib/vault";
import { newId } from "@/lib/crypto";
import { recordActivity } from "@/lib/activity";
import { isProduction } from "@/lib/env";

export type FormState = { error?: string; ok?: boolean; codes?: string[] } | undefined;

const PENDING_COOKIE = "matrix_totp_pending";

/**
 * Empieza la configuración del 2FA: crea una clave nueva, la guarda cifrada en una
 * cookie temporal y devuelve el QR y la clave manual para la app de autenticación.
 */
export async function startTotpSetup(): Promise<{ qr: string; manual: string } | { error: string }> {
  const s = await getSession();
  if (!s) return { error: "Tu sesión ha caducado." };
  if (s.user.totpEnabled && !s.session.twoFactorVerifiedAt) return { error: "Verifica primero tu código actual." };
  const key = newTotpKey();
  (await cookies()).set(PENDING_COOKIE, seal(keyToBase64(key)), {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction(),
    path: "/",
    maxAge: 60 * 15,
  });
  const qr = await QRCode.toDataURL(totpUri(s.user.email, key), { margin: 1, width: 220, color: { dark: "#0a0a0a", light: "#ffffff" } });
  return { qr, manual: totpManualKey(key) };
}

/** Paso final de la configuración: comprueba el primer código y activa el 2FA. */
export async function confirmTotpSetup(_prev: FormState, form: FormData): Promise<FormState> {
  const s = await getSession();
  if (!s) redirect("/login");
  const pending = (await cookies()).get(PENDING_COOKIE)?.value;
  if (!pending) return { error: "La configuración caducó. Recarga la página para generar un QR nuevo." };
  let keyB64: string;
  try {
    keyB64 = open(pending);
  } catch {
    return { error: "La configuración caducó. Recarga la página." };
  }
  const code = String(form.get("code") ?? "");
  if (!verifyTotp(keyFromBase64(keyB64), code)) return { error: "Código incorrecto. Revisa la hora del teléfono e inténtalo otra vez." };

  const codes = newBackupCodes();
  const d = db();
  await d.update(schema.users).set({ totpKey: seal(keyB64), totpEnabled: true }).where(eq(schema.users.id, s.user.id));
  await d.delete(schema.backupCodes).where(eq(schema.backupCodes.userId, s.user.id));
  await d.insert(schema.backupCodes).values(codes.map((c) => ({ id: newId(), userId: s.user.id, codeHash: hashBackupCode(c) })));
  await markTwoFactorVerified(s.session.id);
  (await cookies()).delete(PENDING_COOKIE);
  await recordActivity({ actorId: s.user.id, verb: "2fa.enabled", entityType: "security", summary: "Verificación en dos pasos activada" });
  return { ok: true, codes };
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

