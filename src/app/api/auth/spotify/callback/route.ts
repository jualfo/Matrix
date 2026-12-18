import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { takeOAuthState } from "@/lib/auth/oauth-flow";
import { saveIntegration } from "@/lib/integrations";
import { recordActivity } from "@/lib/activity";
import { SPOTIFY_SCOPES, spotifyClient } from "@/lib/spotify";

export async function GET(req: NextRequest) {
  const back = (q: string) => NextResponse.redirect(new URL(`/musica/conexion?${q}`, process.env.APP_URL));
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt) return NextResponse.redirect(new URL("/login", process.env.APP_URL));
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const saved = await takeOAuthState("spotify");
  if (req.nextUrl.searchParams.get("error")) return back("error=denied");
  if (!code || !state || state !== saved.state) return back("error=state");
  const client = spotifyClient();
  if (!client) return back("error=off");
  try {
    const t = await client.validateAuthorizationCode(code, null);
    const meRes = await fetch("https://api.spotify.com/v1/me", { headers: { Authorization: `Bearer ${t.accessToken()}` } });
    if (!meRes.ok) {
      const body = await meRes.text();
      console.error("[spotify] /me", meRes.status, body.slice(0, 300));
      return back(meRes.status === 403 ? "error=premium" : "error=token");
    }
    const me = (await meRes.json()) as { email?: string; display_name?: string; id: string; product?: string };
    await saveIntegration({
      userId: s.user.id,
      provider: "spotify",
      account: me.email ?? me.display_name ?? me.id,
      scopes: SPOTIFY_SCOPES,
      accessToken: t.accessToken(),
      refreshToken: t.hasRefreshToken() ? t.refreshToken() : null,
      expiresAt: t.accessTokenExpiresAt(),
    });
    await recordActivity({ actorId: s.user.id, verb: "integration.connected", entityType: "settings", summary: `Conectó Spotify (${me.display_name ?? me.id}, ${me.product ?? "plan desconocido"})` });
    return NextResponse.redirect(new URL("/musica", process.env.APP_URL));
  } catch (e) {
    console.error("[spotify] callback", e);
    return back("error=token");
  }
}
