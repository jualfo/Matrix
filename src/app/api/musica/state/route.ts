import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { SpotifyError, sp, type SpDevice, type SpPlayback, type SpTrack } from "@/lib/spotify";

/** Lo que suena ahora y los dispositivos disponibles (se consulta cada pocos segundos). */
export async function GET() {
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  try {
    const [playback, devices, queue] = await Promise.all([
      sp<SpPlayback>(s.user.id, "/me/player?additional_types=episode"),
      sp<{ devices: SpDevice[] }>(s.user.id, "/me/player/devices"),
      // La cola no es imprescindible: si falla, el reproductor sigue sin ella.
      sp<{ queue: SpTrack[] }>(s.user.id, "/me/player/queue").catch(() => null),
    ]);
    return NextResponse.json({ playback, devices: devices?.devices ?? [], queue: (queue?.queue ?? []).slice(0, 20) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: e instanceof SpotifyError ? e.message : "Error con Spotify" }, { status: 502 });
  }
}
