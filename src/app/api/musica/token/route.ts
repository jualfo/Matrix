import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { spotifyToken } from "@/lib/spotify";

/** Token para el reproductor web de Spotify dentro de Matrix (requiere Premium). */
export async function GET() {
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  try {
    return NextResponse.json({ token: await spotifyToken(s.user.id) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status: 400 });
  }
}
