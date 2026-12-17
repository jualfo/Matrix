import type { NextRequest } from "next/server";
import { github, upsertUserFromProfile, LoginError } from "@/lib/auth/oauth";
import { takeOAuthState } from "@/lib/auth/oauth-flow";
import { finishLogin, loginErrorRedirect } from "@/lib/auth/finish";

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
    const headers = {
      Authorization: `Bearer ${tokens.accessToken()}`,
      "User-Agent": "Matrix",
      Accept: "application/vnd.github+json",
    };
    const [userRes, emailsRes] = await Promise.all([
      fetch("https://api.github.com/user", { headers }),
      fetch("https://api.github.com/user/emails", { headers }),
    ]);
    if (!userRes.ok || !emailsRes.ok) return loginErrorRedirect("provider");
    const user = (await userRes.json()) as GhUser;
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
    return finishLogin(userId, "github");
  } catch (err) {
    if (err instanceof LoginError) return loginErrorRedirect(err.code);
    console.error("[auth/github]", err);
    return loginErrorRedirect("provider");
  }
}
