import { generateState } from "arctic";
import { NextResponse } from "next/server";
import { github } from "@/lib/auth/oauth";
import { saveOAuthState } from "@/lib/auth/oauth-flow";

export async function GET() {
  const client = github();
  if (!client) return NextResponse.redirect(new URL("/login?error=provider_off", process.env.APP_URL));
  const state = generateState();
  const url = client.createAuthorizationURL(state, ["read:user", "user:email"]);
  await saveOAuthState("github", state);
  return NextResponse.redirect(url);
}
