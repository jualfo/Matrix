import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { newId } from "@/lib/crypto";
import { open, seal } from "@/lib/vault";
import { google } from "@/lib/auth/oauth";

export const GOOGLE_WORKSPACE_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/gmail.modify",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.readonly",
];

export const GITHUB_SCOPES = ["read:user", "user:email", "repo", "workflow", "read:org"];

export async function saveIntegration(input: {
  userId: string;
  provider: "google" | "github";
  account: string;
  scopes: string[];
  accessToken: string;
  refreshToken?: string | null;
  expiresAt?: Date | null;
}) {
  const d = db();
  const [existing] = await d
    .select()
    .from(schema.integrations)
    .where(
      and(
        eq(schema.integrations.userId, input.userId),
        eq(schema.integrations.provider, input.provider),
        eq(schema.integrations.account, input.account),
      ),
    )
    .limit(1);
  const values = {
    scopes: input.scopes.join(" "),
    accessToken: seal(input.accessToken),
    // Google solo devuelve refresh token la primera vez: no lo pisamos con null.
    ...(input.refreshToken ? { refreshToken: seal(input.refreshToken) } : {}),
    expiresAt: input.expiresAt ?? null,
  };
  if (existing) {
    await d.update(schema.integrations).set(values).where(eq(schema.integrations.id, existing.id));
    return existing.id;
  }
  const id = newId();
  await d.insert(schema.integrations).values({ id, userId: input.userId, provider: input.provider, account: input.account, ...values });
  return id;
}

export class IntegrationError extends Error {}

/** Token de acceso de Google vigente (lo renueva si caducó). */
export async function googleAccessToken(integrationId: string): Promise<string> {
  const d = db();
  const [row] = await d.select().from(schema.integrations).where(eq(schema.integrations.id, integrationId)).limit(1);
  if (!row) throw new IntegrationError("La cuenta de Google ya no está conectada.");
  if (row.expiresAt && row.expiresAt.getTime() - Date.now() > 60_000) return open(row.accessToken);
  if (!row.refreshToken) throw new IntegrationError("Vuelve a conectar la cuenta de Google.");
  const client = google();
  if (!client) throw new IntegrationError("Google no está configurado.");
  try {
    const tokens = await client.refreshAccessToken(open(row.refreshToken));
    const accessToken = tokens.accessToken();
    await d
      .update(schema.integrations)
      .set({ accessToken: seal(accessToken), expiresAt: tokens.accessTokenExpiresAt() })
      .where(eq(schema.integrations.id, row.id));
    return accessToken;
  } catch {
    throw new IntegrationError(`Google pidió volver a conectar ${row.account}.`);
  }
}

export async function listIntegrations(userId: string, provider?: "google" | "github") {
  return db()
    .select({
      id: schema.integrations.id,
      provider: schema.integrations.provider,
      account: schema.integrations.account,
      scopes: schema.integrations.scopes,
      updatedAt: schema.integrations.updatedAt,
    })
    .from(schema.integrations)
    .where(provider ? and(eq(schema.integrations.userId, userId), eq(schema.integrations.provider, provider)) : eq(schema.integrations.userId, userId));
}

/** Token de GitHub del usuario (con permiso de repos), o null si no lo ha dado. */
export async function githubToken(userId: string): Promise<string | null> {
  const [row] = await db()
    .select()
    .from(schema.integrations)
    .where(and(eq(schema.integrations.userId, userId), eq(schema.integrations.provider, "github")))
    .limit(1);
  if (!row || !row.scopes.split(" ").includes("repo")) return null;
  return open(row.accessToken);
}
