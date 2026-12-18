import { getSession } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";

/** Sesión con 2FA y permiso para ver la casa. */
export async function casaAllowed() {
  const s = await getSession();
  return !!s?.session.twoFactorVerifiedAt && can(s.user.role, "infra.manage");
}
