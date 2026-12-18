import { generateState } from "arctic";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { saveOAuthState } from "@/lib/auth/oauth-flow";
import { SPOTIFY_SCOPES, spotifyClient } from "@/lib/spotify";

/** Conectar Spotify (con sesión de Matrix ya iniciada). */
export async function GET() {
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt) return NextResponse.redirect(new URL("/login", process.env.APP_URL));
  const client = spotifyClient();
  if (!client) return NextResponse.redirect(new URL("/musica/conexion?error=off", process.env.APP_URL));
  const state = generateState();
  const url = client.createAuthorizationURL(state, null, SPOTIFY_SCOPES);
  url.searchParams.set("show_dialog", "true");
  await saveOAuthState("spotify", state, undefined, { mode: "connect", back: "/musica" });
  return NextResponse.redirect(url);
}
