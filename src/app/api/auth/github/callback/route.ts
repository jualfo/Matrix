import { NextResponse, type NextRequest } from "next/server";
import { github, upsertUserFromProfile, LoginError } from "@/lib/auth/oauth";
import { takeOAuthState } from "@/lib/auth/oauth-flow";
import { finishLogin, loginErrorRedirect } from "@/lib/auth/finish";
import { getSession } from "@/lib/auth";
import { saveIntegration } from "@/lib/integrations";
import { recordActivity } from "@/lib/activity";
import { env } from "@/lib/env";

type GhUser = { id: number; login: string; name: string | null; avatar_url: string };
type GhEmail = { email: string; primary: boolean; verified: boolean };

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const saved = await takeOAuthState("github");
  const client = github();
  if (!client || !code || !state || !saved.state || state !== saved.state) return loginErrorRedirect("state");
  try {
    const tokens = await client.validateAuthorizationCode(code);
    const accessToken = tokens.accessToken();
    const headers = { Authorization: `Bearer ${accessToken}`, "User-Agent": "Matrix", Accept: "application/vnd.github+json" };
    const [userRes, emailsRes] = await Promise.all([
      fetch("https://api.github.com/user", { headers }),
      fetch("https://api.github.com/user/emails", { headers }),
    ]);
    if (!userRes.ok || !emailsRes.ok) return loginErrorRedirect("provider");
    const user = (await userRes.json()) as GhUser;
    // GitHub devuelve los permisos concedidos en la cabecera X-OAuth-Scopes.
    const scopes = (userRes.headers.get("x-oauth-scopes") ?? "").split(",").map((s) => s.trim()).filter(Boolean);

    if (saved.intent.mode === "connect") {
      const s = await getSession();
      if (!s?.session.twoFactorVerifiedAt) return NextResponse.redirect(new URL("/login", env().APP_URL));
      await saveIntegration({ userId: s.user.id, provider: "github", account: user.login, scopes, accessToken });
      await recordActivity({ actorId: s.user.id, verb: "integration.github", entityType: "settings", summary: `Conectó GitHub (@${user.login})` });
      return NextResponse.redirect(new URL(saved.intent.back ?? "/github", env().APP_URL));
    }

    const emails = (await emailsRes.json()) as GhEmail[];
    const primary = emails.find((e) => e.primary && e.verified) ?? emails.find((e) => e.verified);
    if (!primary) return loginErrorRedirect("unverified");
    const userId = await upsertUserFromProfile({
      provider: "github",
      providerUserId: String(user.id),
      email: primary.email,
      emailVerified: true,
      name: user.name ?? user.login,
      image: user.avatar_url,
    });
    await saveIntegration({ userId, provider: "github", account: user.login, scopes, accessToken });
    return finishLogin(userId, "github");
  } catch (err) {
    if (err instanceof LoginError) return loginErrorRedirect(err.code);
    console.error("[auth/github]", err);
    return loginErrorRedirect("provider");
  }
}
