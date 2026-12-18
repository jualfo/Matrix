import { decodeIdToken } from "arctic";
import { NextResponse, type NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { google, upsertUserFromProfile, LoginError } from "@/lib/auth/oauth";
import { takeOAuthState } from "@/lib/auth/oauth-flow";
import { finishLogin, loginErrorRedirect } from "@/lib/auth/finish";
import { getSession } from "@/lib/auth";
import { saveIntegration } from "@/lib/integrations";
import { recordActivity } from "@/lib/activity";
import { db, schema } from "@/db";
import { newId } from "@/lib/crypto";
import { env } from "@/lib/env";

type GoogleClaims = { sub: string; email: string; email_verified: boolean; name?: string; picture?: string };

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const saved = await takeOAuthState("google");
  const client = google();
  if (!client || !code || !state || !saved.state || state !== saved.state || !saved.verifier) {
    return saved.intent.mode === "connect" ? back(saved.intent.back, "error=state") : loginErrorRedirect("state");
  }
  try {
    const tokens = await client.validateAuthorizationCode(code, saved.verifier);
    const claims = decodeIdToken(tokens.idToken()) as GoogleClaims;

    // Conectar Gmail/Calendar a una sesión ya iniciada.
    if (saved.intent.mode === "connect") {
      const s = await getSession();
      if (!s?.session.twoFactorVerifiedAt) return NextResponse.redirect(new URL("/login", env().APP_URL));
      const email = claims.email.toLowerCase();
      const integrationId = await saveIntegration({
        userId: s.user.id,
        provider: "google",
        account: email,
        scopes: tokens.scopes(),
        accessToken: tokens.accessToken(),
        refreshToken: tokens.hasRefreshToken() ? tokens.refreshToken() : null,
        expiresAt: tokens.accessTokenExpiresAt(),
      });
      if (saved.intent.purpose === "youtube") {
        await recordActivity({ actorId: s.user.id, verb: "integration.google", entityType: "settings", summary: `Conectó YouTube (${email})` });
        return back(saved.intent.back, "conectado=youtube");
      }
      const d = db();
      const [acc] = await d
        .select()
        .from(schema.mailAccounts)
        .where(and(eq(schema.mailAccounts.ownerId, s.user.id), eq(schema.mailAccounts.email, email)))
        .limit(1);
      if (!acc) {
        const any = await d.select({ id: schema.mailAccounts.id }).from(schema.mailAccounts).where(eq(schema.mailAccounts.ownerId, s.user.id)).limit(1);
        await d.insert(schema.mailAccounts).values({
          id: newId(),
          ownerId: s.user.id,
          kind: "gmail",
          label: "Gmail",
          email,
          color: "#ea4335",
          integrationId,
          isDefault: any.length === 0,
        });
      } else if (acc.integrationId !== integrationId) {
        await d.update(schema.mailAccounts).set({ integrationId, lastError: null }).where(eq(schema.mailAccounts.id, acc.id));
      }
      await recordActivity({ actorId: s.user.id, verb: "integration.google", entityType: "settings", summary: `Conectó Google (${email})` });
      return back(saved.intent.back, "conectado=google");
    }

    const userId = await upsertUserFromProfile({
      provider: "google",
      providerUserId: claims.sub,
      email: claims.email,
      emailVerified: claims.email_verified === true,
      name: claims.name ?? "",
      image: claims.picture ?? null,
    });
    return finishLogin(userId, "google");
  } catch (err) {
    if (err instanceof LoginError) return loginErrorRedirect(err.code);
    console.error("[auth/google]", err);
    return saved.intent.mode === "connect" ? back(saved.intent.back, "error=provider") : loginErrorRedirect("provider");
  }
}

function back(path: string | undefined, query: string) {
  const url = new URL(path ?? "/", env().APP_URL);
  for (const [k, v] of new URLSearchParams(query)) url.searchParams.set(k, v);
  return NextResponse.redirect(url);
}
