import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { can, type Permission } from "./permissions";
import { hasRecentTwoFactor, validateSession, type SessionWithUser } from "./session";

export class AuthError extends Error {
  constructor(
    message: string,
    public code: "unauthenticated" | "two_factor" | "forbidden" | "step_up",
  ) {
    super(message);
  }
}

/** Sesión de la petición actual (memorizada por petición). */
export const getSession = cache(validateSession);

/**
 * Para páginas: exige sesión válida con 2FA completado.
 * Redirige a /login o a /2fa según el caso.
 */
export async function requireUser(): Promise<SessionWithUser> {
  const s = await getSession();
  if (!s) redirect("/login");
  if (!s.user.totpEnabled) redirect("/2fa/configurar");
  if (!s.session.twoFactorVerifiedAt) redirect("/2fa");
  return s;
}

/** Para acciones del servidor: igual que requireUser, más el permiso pedido. Lanza en vez de redirigir. */
export async function authorize(permission?: Permission): Promise<SessionWithUser> {
  const s = await getSession();
  if (!s) throw new AuthError("Tu sesión ha caducado. Vuelve a entrar.", "unauthenticated");
  if (!s.user.totpEnabled || !s.session.twoFactorVerifiedAt)
    throw new AuthError("Completa la verificación en dos pasos.", "two_factor");
  if (permission && !can(s.user.role, permission))
    throw new AuthError("No tienes permiso para esta acción.", "forbidden");
  return s;
}

/** Acciones sensibles: además exige un 2FA de los últimos 15 minutos. */
export async function authorizeStepUp(permission?: Permission): Promise<SessionWithUser> {
  const s = await authorize(permission);
  if (!hasRecentTwoFactor(s.session)) throw new AuthError("Confirma con tu código 2FA.", "step_up");
  return s;
}
