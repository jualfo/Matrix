import { decodeIdToken } from "arctic";
import type { NextRequest } from "next/server";
import { google, upsertUserFromProfile, LoginError } from "@/lib/auth/oauth";
import { takeOAuthState } from "@/lib/auth/oauth-flow";
import { finishLogin, loginErrorRedirect } from "@/lib/auth/finish";

type GoogleClaims = { sub: string; email: string; email_verified: boolean; name?: string; picture?: string };

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const saved = await takeOAuthState("google");
  const client = google();
  if (!client || !code || !state || !saved.state || state !== saved.state || !saved.verifier) {
    return loginErrorRedirect("state");
  }
  try {
    const tokens = await client.validateAuthorizationCode(code, saved.verifier);
    const claims = decodeIdToken(tokens.idToken()) as GoogleClaims;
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
    return loginErrorRedirect("provider");
  }
}

