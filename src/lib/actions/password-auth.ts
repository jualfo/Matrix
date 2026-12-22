"use server";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { env, allowedEmails } from "@/lib/env";
import { newId, safeEqual, sha256Hex } from "@/lib/crypto";
import { createSession } from "@/lib/auth/session";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/auth/password";
import { recordActivity } from "@/lib/activity";

export type AuthFormState = { error?: string; fieldErrors?: Record<string, string> } | undefined;

const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;
// Hash de relleno: si el correo no existe se compara igual, para no revelar qué cuentas hay.
const DUMMY_HASH = "scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA$" + "A".repeat(86);

const email = z.string().trim().toLowerCase().email("Escribe un correo válido.").max(255);

/** Entrar con correo y contraseña; después pide el 2FA como con Google/GitHub. */
const WRONG = "Correo o contraseña incorrectos. Tras varios intentos fallidos hay que esperar 15 minutos.";

export async function signInWithPassword(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const parsed = z.object({ email, password: z.string().min(1, "Escribe tu contraseña.").max(200) }).safeParse({
    email: form.get("email"),
    password: form.get("password"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { email: mail, password } = parsed.data;

  const d = db();
  const [user] = await d.select().from(schema.users).where(eq(schema.users.email, mail)).limit(1);
  // Bloqueada: mismo mensaje que una contraseña incorrecta (si dijera «demasiados intentos», revelaría que el correo existe).
  if (user?.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    await verifyPassword(password, DUMMY_HASH);
    return { error: WRONG };
  }
  const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok || !allowedEmails().includes(mail)) {
    if (user) {
      const fails = user.failedLogins + 1;
      await d
        .update(schema.users)
        .set({ failedLogins: fails >= MAX_FAILS ? 0 : fails, lockedUntil: fails >= MAX_FAILS ? new Date(Date.now() + LOCK_MS) : null })
        .where(eq(schema.users.id, user.id));
    }
    // Solo se anota el correo si es de una cuenta: lo que escriba un desconocido no se guarda.
    await recordActivity({ actorId: user?.id ?? null, verb: "login.failed", entityType: "auth", summary: user ? `Contraseña incorrecta para ${mail}` : "Intento de entrar con un correo que no tiene cuenta" });
    return { error: WRONG };
  }

  await d.update(schema.users).set({ failedLogins: 0, lockedUntil: null }).where(eq(schema.users.id, user.id));
  await createSession(user.id);
  await recordActivity({ actorId: user.id, verb: "login.success", entityType: "auth", summary: "Inicio de sesión con correo y contraseña" });
  redirect(user.totpEnabled ? "/2fa" : "/2fa/configurar");
}

/**
 * Crear cuenta con correo y contraseña. Solo para correos autorizados y con el
 * código de instalación (así nadie más puede adelantarse a registrar tu correo).
 * La primera cuenta de la instalación queda como Owner. Luego se configura el 2FA.
 */
export async function registerWithPassword(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const setupCode = env().MATRIX_SETUP_CODE?.trim();
  if (!setupCode) return { error: "El registro con correo está cerrado. Entra con Google o GitHub." };

  const parsed = z
    .object({
      name: z.string().trim().min(2, "Escribe tu nombre.").max(120),
      email,
      password: z.string().max(200),
      confirm: z.string(),
      code: z.string().trim().min(1, "Escribe el código de instalación."),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { error: "Revisa los campos marcados.", fieldErrors };
  }
  const v = parsed.data;
  const problem = passwordProblem(v.password, v.email);
  if (problem) return { fieldErrors: { password: problem } };
  if (v.password !== v.confirm) return { fieldErrors: { confirm: "Las contraseñas no coinciden." } };
  if (!safeEqual(sha256Hex(v.code), sha256Hex(setupCode))) {
    await recordActivity({ actorId: null, verb: "register.denied", entityType: "auth", summary: `Código de instalación incorrecto (${v.email})` });
    return { fieldErrors: { code: "El código de instalación no es correcto." } };
  }
  if (!allowedEmails().includes(v.email)) {
    await recordActivity({ actorId: null, verb: "register.denied", entityType: "auth", summary: `Registro denegado para ${v.email}` });
    return { fieldErrors: { email: "Ese correo no tiene acceso a Matrix." } };
  }

  const d = db();
  const [existing] = await d.select().from(schema.users).where(eq(schema.users.email, v.email)).limit(1);
  if (existing?.passwordHash) return { error: "Ese correo ya tiene contraseña. Entra desde «Entrar»." };

  const passwordHash = await hashPassword(v.password);
  let userId = existing?.id;
  if (existing) {
    // Cuenta creada antes con Google/GitHub: se le añade la contraseña.
    await d.update(schema.users).set({ passwordHash, failedLogins: 0, lockedUntil: null }).where(eq(schema.users.id, existing.id));
  } else {
    const anyUser = await d.select({ id: schema.users.id }).from(schema.users).limit(1);
    userId = newId();
    await d.insert(schema.users).values({
      id: userId,
      email: v.email,
      name: v.name,
      role: anyUser.length === 0 ? "owner" : "viewer",
      passwordHash,
    });
  }
  await recordActivity({
    actorId: userId!,
    verb: existing ? "user.password_set" : "user.created",
    entityType: "auth",
    entityId: userId!,
    summary: existing ? `Contraseña creada para ${v.email}` : `Cuenta creada con correo para ${v.email}`,
  });
  await createSession(userId!);
  redirect(existing?.totpEnabled ? "/2fa" : "/2fa/configurar");
}
