import { generateState } from "arctic";
import { NextResponse } from "next/server";
import { github } from "@/lib/auth/oauth";
import { saveOAuthState } from "@/lib/auth/oauth-flow";
import { getSession } from "@/lib/auth";
import { GITHUB_SCOPES } from "@/lib/integrations";
import { env } from "@/lib/env";

/** Da a Matrix permiso sobre los repos (para quien entró con Google). */
export async function GET() {
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt) return NextResponse.redirect(new URL("/login", env().APP_URL));
  const client = github();
  if (!client) return NextResponse.redirect(new URL("/github?error=github_off", env().APP_URL));
  const state = generateState();
  const url = client.createAuthorizationURL(state, GITHUB_SCOPES);
  await saveOAuthState("github", state, undefined, { mode: "connect", back: "/github" });
  return NextResponse.redirect(url);
}
