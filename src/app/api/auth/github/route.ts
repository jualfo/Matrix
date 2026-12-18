import { generateState } from "arctic";
import { NextResponse } from "next/server";
import { github } from "@/lib/auth/oauth";
import { saveOAuthState } from "@/lib/auth/oauth-flow";
import { GITHUB_SCOPES } from "@/lib/integrations";

export async function GET() {
  const client = github();
  if (!client) return NextResponse.redirect(new URL("/login?error=provider_off", process.env.APP_URL));
  const state = generateState();
  // Al entrar con GitHub se pide también acceso a los repos (módulo GitHub).
  const url = client.createAuthorizationURL(state, GITHUB_SCOPES);
  await saveOAuthState("github", state);
  return NextResponse.redirect(url);
}
