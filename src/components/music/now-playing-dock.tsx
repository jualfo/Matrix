"use client";
import { usePathname } from "next/navigation";
import { NowPlaying, type NowPlayingTrack } from "@/components/arc/now-playing/now-playing";
import { useSpotify } from "@/components/music/spotify-provider";
import { toMediaTrack } from "@/lib/music/tracks";

const BLANK = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'/%3E";

/** Mini reproductor fijo (bloque Pro «Now playing»): controla Spotify desde cualquier página y se abre en el reproductor completo. */
export function NowPlayingDock() {
  const spotify = useSpotify();
  const pathname = usePathname();
  const pb = spotify?.playback;
  // En Música ya está el reproductor grande; en IA 360 taparía la caja de mensaje; sin nada sonando no estorba.
  if (!spotify?.enabled || !pb?.item || pathname.startsWith("/musica") || pathname.startsWith("/ia")) return null;
  const { queue, position, run, optimistic, skipLocal, refresh } = spotify;
  const toTrack = (t: ReturnType<typeof toMediaTrack>): NowPlayingTrack => ({ id: t.id, title: t.title, artist: t.artist, duration: t.length, artwork: t.cover ?? BLANK, artworkAlt: t.coverAlt });
  const tracks = [toTrack(toMediaTrack(pb.item)), ...queue.slice(0, 10).map(toTrack)];

  return (
    <div className="pointer-events-none fixed bottom-3 right-3 z-40 w-[min(21rem,calc(100vw-1.5rem))] md:bottom-4 md:right-4">
      <NowPlaying
        dock
        label="Sonando en Spotify"
        tracks={tracks}
        index={0}
        playing={pb.is_playing}
        currentTime={position / 1000}
        onPlayingChange={(playing) => {
          optimistic((p) => ({ ...p, is_playing: playing, progress_ms: position }));
          run(playing ? { op: "play" } : { op: "pause" });
        }}
        onSeek={(seconds) => {
          optimistic((p) => ({ ...p, progress_ms: Math.round(seconds * 1000) }));
          run({ op: "seek", ms: Math.round(seconds * 1000) });
        }}
        onSkip={(direction, auto) => {
          // Al terminar la canción Spotify ya pasa a la siguiente: solo se vuelve a leer.
          if (auto) return refresh();
          if (direction > 0) skipLocal();
          run({ op: direction > 0 ? "next" : "previous" });
        }}
      />
    </div>
  );
}
