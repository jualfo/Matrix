import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { clearSessionCookie, invalidateSession } from "@/lib/auth/session";
import { recordActivity } from "@/lib/activity";
import { env } from "@/lib/env";

export async function POST() {
  const s = await getSession();
  if (s) {
    await invalidateSession(s.session.id);
    await recordActivity({ actorId: s.user.id, verb: "logout", entityType: "auth", summary: "Cierre de sesión" });
  }
  await clearSessionCookie();
  return NextResponse.redirect(new URL("/login", env().APP_URL), { status: 303 });
}
