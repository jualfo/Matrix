import "server-only";
import { getSession } from "@/lib/auth";

export async function marketSession() {
  const s = await getSession();
  return s?.session.twoFactorVerifiedAt ? s : null;
}
