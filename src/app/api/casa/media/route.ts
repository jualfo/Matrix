import { NextResponse } from "next/server";
import { HaError, haStates } from "@/lib/ha/client";
import { casaAllowed } from "../_auth";

/** Lo que suena en los reproductores de la casa (Alexa, altavoces, TV): para el mini reproductor de Matrix. */
export async function GET() {
  if (!(await casaAllowed())) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  try {
    const players = (await haStates())
      .filter((x) => x.entity_id.startsWith("media_player.") && (x.state === "playing" || x.state === "paused") && x.attributes.media_title)
      .map((x) => {
        const a = x.attributes as Record<string, unknown>;
        const pic = typeof a.entity_picture === "string" && a.entity_picture.startsWith("/") ? `/api/casa/image?path=${encodeURIComponent(a.entity_picture)}` : null;
        const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
        return {
          id: x.entity_id,
          name: String(a.friendly_name ?? x.entity_id),
          playing: x.state === "playing",
          title: String(a.media_title),
          artist: [a.media_artist, a.media_album_name].filter(Boolean).map(String).join(" · ") || String(a.app_name ?? ""),
          picture: pic,
          duration: num(a.media_duration),
          position: num(a.media_position),
          positionAt: typeof a.media_position_updated_at === "string" ? a.media_position_updated_at : null,
        };
      });
    return NextResponse.json({ players }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: e instanceof HaError ? e.message : "Error con Home Assistant" }, { status: 502 });
  }
}
