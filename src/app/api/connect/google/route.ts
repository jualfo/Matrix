import { generateCodeVerifier, generateState } from "arctic";
import { NextResponse, type NextRequest } from "next/server";
import { google } from "@/lib/auth/oauth";
import { saveOAuthState } from "@/lib/auth/oauth-flow";
import { getSession } from "@/lib/auth";
import { GOOGLE_WORKSPACE_SCOPES } from "@/lib/integrations";
import { env } from "@/lib/env";

/** Conecta una cuenta de Google (Gmail + Calendar) a la sesión actual. */
export async function GET(req: NextRequest) {
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt) return NextResponse.redirect(new URL("/login", env().APP_URL));
  const client = google();
  if (!client) return NextResponse.redirect(new URL("/correo/cuentas?error=google_off", env().APP_URL));
  const state = generateState();
  const verifier = generateCodeVerifier();
  const url = client.createAuthorizationURL(state, verifier, GOOGLE_WORKSPACE_SCOPES);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent select_account");
  url.searchParams.set("include_granted_scopes", "true");
  const back = req.nextUrl.searchParams.get("back") ?? "/correo/cuentas";
  const purpose = back.startsWith("/musica") ? "youtube" : "mail";
  await saveOAuthState("google", state, verifier, { mode: "connect", back, purpose });
  return NextResponse.redirect(url);
}
