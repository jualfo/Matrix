"use client";
import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { NowPlaying, type NowPlayingTrack } from "@/components/arc/now-playing/now-playing";
import { useSpotify } from "@/components/music/spotify-provider";
import { useYt } from "@/components/music/yt-dock";
import { haCall } from "@/lib/actions/ha";
import { pickSource, toMediaTrack, type HomePlayer } from "@/lib/music/tracks";
import { dockPosition } from "@/lib/music/dock";

const BLANK = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'/%3E";

/** Lo que suena en los reproductores de la casa (Home Assistant), consultado cada pocos segundos. */
function useHomePlayers(enabled: boolean) {
  const [players, setPlayers] = useState<HomePlayer[]>([]);
  const [at, setAt] = useState(0);
  const load = useCallback(async () => {
    const r = await fetch("/api/casa/media", { cache: "no-store" }).catch(() => null);
    if (!r?.ok) return false;
    const j = (await r.json().catch(() => null)) as { players?: HomePlayer[] } | null;
    setPlayers(j?.players ?? []);
    setAt(Date.now());
    return true;
  }, []);
  useEffect(() => {
    if (!enabled) return;
    let wait = 8000;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      const ok = document.visibilityState !== "visible" || (await load());
      // Si Home Assistant no responde, se espera cada vez más (hasta 2 minutos).
      wait = ok ? 8000 : Math.min(wait * 2, 120_000);
      timer = setTimeout(tick, wait);
    };
    timer = setTimeout(tick, 0);
    return () => clearTimeout(timer);
  }, [enabled, load]);
  return { players, at, refresh: () => setTimeout(() => void load(), 600) };
}

/**
 * El único mini reproductor de Matrix (bloque Pro «Now playing»), sea cual sea la fuente:
 * YouTube Music (con su vídeo visible, en su propio dock), Spotify o un reproductor de la casa.
 */
export function NowPlayingDock({ home = false }: { home?: boolean }) {
  const spotify = useSpotify();
  const youtube = useYt().current;
  const pathname = usePathname();
  const casa = useHomePlayers(home);
  const [now, setNow] = useState(0);
  const pb = spotify?.playback;
  const source = pickSource({
    youtube: !!youtube,
    // En Música ya está el reproductor grande de Spotify.
    spotify: !!(spotify?.enabled && pb?.item && pathname !== "/musica"),
    spotifyPlaying: !!pb?.is_playing,
    home: casa.players,
  });
  const homePlayer = source?.kind === "home" ? source.player : null;

  // El reloj de la casa corre mientras suena, desde la última posición que dio Home Assistant.
  useEffect(() => {
    if (!homePlayer?.playing) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [homePlayer?.playing, homePlayer?.id]);

  if (!source || source.kind === "youtube") return null;

  if (source.kind === "spotify" && spotify && pb?.item) {
    const { queue, position, run, optimistic, skipLocal, refresh } = spotify;
    const toTrack = (t: ReturnType<typeof toMediaTrack>): NowPlayingTrack => ({ id: t.id, title: t.title, artist: t.artist, duration: t.length, artwork: t.cover ?? BLANK, artworkAlt: t.coverAlt });
    return (
      <div className={dockPosition(pathname)}>
        <NowPlaying
          dock
          label="Sonando en Spotify"
          tracks={[toTrack(toMediaTrack(pb.item)), ...queue.slice(0, 10).map(toTrack)]}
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

  if (!homePlayer) return null;
  const p = homePlayer;
  const call = (service: string, data: Record<string, unknown> = {}) => void haCall("media_player", service, { entity_id: p.id, ...data }).then(casa.refresh);
  const elapsed = p.playing && p.positionAt ? Math.max(0, ((now || casa.at) - Date.parse(p.positionAt)) / 1000) : 0;
  return (
    <div className={dockPosition(pathname)}>
      <NowPlaying
        dock
        label={`Sonando en ${p.name}`}
        tracks={[{ id: `${p.id}:${p.title}`, title: p.title, artist: [p.artist, p.name].filter(Boolean).join(" · "), duration: p.duration || 3600, artwork: p.picture ?? BLANK, artworkAlt: p.title }]}
        index={0}
        playing={p.playing}
        currentTime={(p.position ?? 0) + elapsed}
        onPlayingChange={(playing) => call(playing ? "media_play" : "media_pause")}
        onSeek={(seconds) => call("media_seek", { seek_position: Math.round(seconds) })}
        onSkip={(direction, auto) => {
          if (auto) return casa.refresh();
          call(direction > 0 ? "media_next_track" : "media_previous_track");
        }}
      />
    </div>
  );
}
