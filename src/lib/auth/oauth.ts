import "server-only";
import { GitHub, Google } from "arctic";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { env, allowedEmails } from "@/lib/env";
import { newId } from "@/lib/crypto";
import { recordActivity } from "@/lib/activity";

export type Provider = "google" | "github";

export function google() {
  const e = env();
  if (!e.GOOGLE_CLIENT_ID || !e.GOOGLE_CLIENT_SECRET) return null;
  return new Google(e.GOOGLE_CLIENT_ID, e.GOOGLE_CLIENT_SECRET, `${e.APP_URL}/api/auth/google/callback`);
}

export function github() {
  const e = env();
  if (!e.GITHUB_CLIENT_ID || !e.GITHUB_CLIENT_SECRET) return null;
  return new GitHub(e.GITHUB_CLIENT_ID, e.GITHUB_CLIENT_SECRET, `${e.APP_URL}/api/auth/github/callback`);
}

export type OAuthProfile = {
  provider: Provider;
  providerUserId: string;
  email: string;
  emailVerified: boolean;
  name: string;
  image: string | null;
};

export class LoginError extends Error {
  constructor(public code: "not_allowed" | "unverified" | "provider") {
    super(code);
  }
}

/**
 * Busca o crea al usuario a partir del perfil del proveedor.
 * Solo entran correos verificados y presentes en MATRIX_ALLOWED_EMAILS.
 * El primer usuario de la instalación es Owner.
 */
export async function upsertUserFromProfile(p: OAuthProfile) {
  const email = p.email.trim().toLowerCase();
  if (!p.emailVerified) throw new LoginError("unverified");
  const d = db();
  const [invite] = await d.select().from(schema.invitations).where(eq(schema.invitations.email, email)).limit(1);
  if (!allowedEmails().includes(email) && !invite) {
    await recordActivity({
      actorId: null,
      verb: "login.denied",
      entityType: "auth",
      summary: `Acceso denegado para ${email} (${p.provider})`,
    });
    throw new LoginError("not_allowed");
  }

  const linked = await d
    .select()
    .from(schema.oauthAccounts)
    .where(and(eq(schema.oauthAccounts.provider, p.provider), eq(schema.oauthAccounts.providerUserId, p.providerUserId)))
    .limit(1);

  let userId = linked[0]?.userId;
  if (!userId) {
    const existing = await d.select().from(schema.users).where(eq(schema.users.email, email)).limit(1);
    if (existing[0]) {
      userId = existing[0].id;
    } else {
      const anyUser = await d.select({ id: schema.users.id }).from(schema.users).limit(1);
      userId = newId();
      await d.insert(schema.users).values({
        id: userId,
        email,
        name: p.name || email.split("@")[0],
        image: p.image,
        role: anyUser.length === 0 ? "owner" : (invite?.role ?? "viewer"),
      });
      if (invite) await d.update(schema.invitations).set({ acceptedAt: new Date() }).where(eq(schema.invitations.id, invite.id));
      await recordActivity({
        actorId: userId,
        verb: "user.created",
        entityType: "auth",
        entityId: userId,
        summary: `Cuenta creada para ${email}`,
      });
    }
    await d.insert(schema.oauthAccounts).values({
      provider: p.provider,
      providerUserId: p.providerUserId,
      userId,
      email,
    });
  }
  if (p.image) await d.update(schema.users).set({ image: p.image }).where(eq(schema.users.id, userId));
  return userId;
}
