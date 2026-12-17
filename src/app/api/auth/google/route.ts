import { generateCodeVerifier, generateState } from "arctic";
import { NextResponse } from "next/server";
import { google } from "@/lib/auth/oauth";
import { saveOAuthState } from "@/lib/auth/oauth-flow";

export async function GET() {
  const client = google();
  if (!client) return NextResponse.redirect(new URL("/login?error=provider_off", process.env.APP_URL));
  const state = generateState();
  const verifier = generateCodeVerifier();
  const url = client.createAuthorizationURL(state, verifier, ["openid", "profile", "email"]);
  url.searchParams.set("prompt", "select_account");
  await saveOAuthState("google", state, verifier);
  return NextResponse.redirect(url);
}
