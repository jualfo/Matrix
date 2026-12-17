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

export async function saveOAuthState(provider: string, state: string, verifier?: string) {
  const c = await cookies();
  c.set(`oauth_${provider}_state`, state, COOKIE_OPTS());
  if (verifier) c.set(`oauth_${provider}_verifier`, verifier, COOKIE_OPTS());
}

export async function takeOAuthState(provider: string) {
  const c = await cookies();
  const state = c.get(`oauth_${provider}_state`)?.value ?? null;
  const verifier = c.get(`oauth_${provider}_verifier`)?.value ?? null;
  c.delete(`oauth_${provider}_state`);
  c.delete(`oauth_${provider}_verifier`);
  return { state, verifier };
}
