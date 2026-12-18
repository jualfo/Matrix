import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { HaError, haAreas, haStates } from "@/lib/ha/client";

let areasCache: { at: number; value: Awaited<ReturnType<typeof haAreas>> } | null = null;

/** Estados de Home Assistant para el panel (se consulta cada pocos segundos). */
export async function GET() {
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt || !can(s.user.role, "infra.view")) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  try {
    if (!areasCache || Date.now() - areasCache.at > 300_000) areasCache = { at: Date.now(), value: await haAreas() };
    const states = (await haStates())
      .filter((x) => x.attributes.hidden !== true)
      .map((x) => ({ id: x.entity_id, state: x.state, name: String(x.attributes.friendly_name ?? x.entity_id), attrs: x.attributes, changed: x.last_changed }));
    return NextResponse.json({ areas: areasCache.value, states }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: e instanceof HaError ? e.message : "Error con Home Assistant" }, { status: 502 });
  }
}
