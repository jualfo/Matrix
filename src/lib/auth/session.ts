import "server-only";
import { cookies, headers } from "next/headers";
import { and, eq, lt, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { newToken, sha256Hex } from "@/lib/crypto";
import { isProduction } from "@/lib/env";
import { borrowedSession } from "./as-user";

export const SESSION_COOKIE = "matrix_session";
const DAY = 24 * 60 * 60 * 1000;
const SESSION_DAYS = 30;
/** Tiempo durante el que un 2FA reciente permite acciones sensibles (ver secretos, SSH…). */
export const STEP_UP_WINDOW_MS = 15 * 60 * 1000;

export type SessionWithUser = {
  session: typeof schema.sessions.$inferSelect;
  user: typeof schema.users.$inferSelect;
};

export async function requestMeta() {
  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim().slice(0, 64) || null;
  const userAgent = (h.get("user-agent") ?? "").slice(0, 300) || null;
  return { ip, userAgent };
}

/** Crea la sesión en BD y deja la cookie. El 2FA queda pendiente. */
export async function createSession(userId: string) {
  const token = newToken();
  const id = sha256Hex(token);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * DAY);
  const { ip, userAgent } = await requestMeta();
  await db().insert(schema.sessions).values({ id, userId, expiresAt, ip, userAgent });
  await setSessionCookie(token, expiresAt);
  return id;
}

async function setSessionCookie(token: string, expiresAt: Date) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction(),
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Valida la cookie contra la BD. Renueva la sesión si le quedan menos de 15 días. */
export async function validateSession(): Promise<SessionWithUser | null> {
  const borrowed = borrowedSession.getStore();
  if (borrowed) return borrowed;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const id = sha256Hex(token);
  const rows = await db()
    .select({ session: schema.sessions, user: schema.users })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.sessions.userId, schema.users.id))
    .where(eq(schema.sessions.id, id))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  const now = Date.now();
  if (row.session.expiresAt.getTime() <= now) {
    await db().delete(schema.sessions).where(eq(schema.sessions.id, id));
    return null;
  }
  const patch: Partial<typeof schema.sessions.$inferInsert> = {};
  if (row.session.expiresAt.getTime() - now < 15 * DAY) {
    patch.expiresAt = new Date(now + SESSION_DAYS * DAY);
  }
  if (now - row.session.lastSeenAt.getTime() > 5 * 60 * 1000) patch.lastSeenAt = new Date(now);
  if (Object.keys(patch).length) {
    await db().update(schema.sessions).set(patch).where(eq(schema.sessions.id, id));
    if (patch.expiresAt) {
      try {
        await setSessionCookie(token, patch.expiresAt);
      } catch {
        // En un Server Component no se pueden escribir cookies; se renovará en la próxima acción.
      }
      row.session.expiresAt = patch.expiresAt;
    }
  }
  return row;
}

export async function markTwoFactorVerified(sessionId: string) {
  await db().update(schema.sessions).set({ twoFactorVerifiedAt: new Date() }).where(eq(schema.sessions.id, sessionId));
}

export function hasRecentTwoFactor(session: SessionWithUser["session"]): boolean {
  return !!session.twoFactorVerifiedAt && Date.now() - session.twoFactorVerifiedAt.getTime() < STEP_UP_WINDOW_MS;
}

export async function invalidateSession(sessionId: string) {
  await db().delete(schema.sessions).where(eq(schema.sessions.id, sessionId));
}

export async function invalidateOtherSessions(userId: string, keepSessionId: string) {
  await db()
    .delete(schema.sessions)
    .where(and(eq(schema.sessions.userId, userId), ne(schema.sessions.id, keepSessionId)));
}

export async function purgeExpiredSessions() {
  await db().delete(schema.sessions).where(lt(schema.sessions.expiresAt, new Date()));
}
