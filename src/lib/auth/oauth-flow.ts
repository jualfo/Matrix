import "server-only";
import { cookies } from "next/headers";
import { isProduction } from "@/lib/env";

const COOKIE_OPTS = () => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: isProduction(),
  path: "/",
  maxAge: 60 * 10,
});

export type OAuthIntent = { mode: "login" | "connect"; back?: string; purpose?: "mail" | "youtube" };

export async function saveOAuthState(provider: string, state: string, verifier?: string, intent: OAuthIntent = { mode: "login" }) {
  const c = await cookies();
  c.set(`oauth_${provider}_state`, state, COOKIE_OPTS());
  if (verifier) c.set(`oauth_${provider}_verifier`, verifier, COOKIE_OPTS());
  c.set(`oauth_${provider}_intent`, JSON.stringify(intent), COOKIE_OPTS());
}

export async function takeOAuthState(provider: string) {
  const c = await cookies();
  const state = c.get(`oauth_${provider}_state`)?.value ?? null;
  const verifier = c.get(`oauth_${provider}_verifier`)?.value ?? null;
  let intent: OAuthIntent = { mode: "login" };
  try {
    const raw = c.get(`oauth_${provider}_intent`)?.value;
    if (raw) intent = JSON.parse(raw);
  } catch {}
  if (intent.back && (!intent.back.startsWith("/") || intent.back.startsWith("//"))) intent.back = "/";
  c.delete(`oauth_${provider}_state`);
  c.delete(`oauth_${provider}_verifier`);
  c.delete(`oauth_${provider}_intent`);
  return { state, verifier, intent };
}
