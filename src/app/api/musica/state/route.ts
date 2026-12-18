import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { SpotifyError, sp, type SpDevice, type SpPlayback } from "@/lib/spotify";

/** Lo que suena ahora y los dispositivos disponibles (se consulta cada pocos segundos). */
export async function GET() {
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  try {
    const [playback, devices] = await Promise.all([sp<SpPlayback>(s.user.id, "/me/player?additional_types=episode"), sp<{ devices: SpDevice[] }>(s.user.id, "/me/player/devices")]);
    return NextResponse.json({ playback, devices: devices?.devices ?? [] }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: e instanceof SpotifyError ? e.message : "Error con Spotify" }, { status: 502 });
  }
}
