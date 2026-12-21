import type { MediaTrack } from "@/components/arc/blocks/media-player/media-player";

/** Una pista o episodio tal como lo da Spotify (los episodios traen `show` e `images` en vez de artistas y álbum). */
export type SpotifyItem = {
  id: string;
  uri: string;
  name: string;
  duration_ms: number;
  artists?: { name: string }[];
  album?: { name: string; images: { url: string; width?: number | null }[] };
  show?: { name: string };
  images?: { url: string; width?: number | null }[];
  external_urls?: { spotify?: string };
};

const largest = (images?: { url: string; width?: number | null }[]) => images?.slice().sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]?.url;

/** Para el reproductor de Arc: título, artista, segundos y carátula. */
export function toMediaTrack(item: SpotifyItem): MediaTrack & { uri: string } {
  return {
    id: item.id,
    uri: item.uri,
    title: item.name,
    artist: item.artists?.map((a) => a.name).join(", ") || item.show?.name || "",
    length: Math.max(1, Math.round(item.duration_ms / 1000)),
    cover: largest(item.album?.images) ?? largest(item.images),
    coverAlt: item.album?.name ?? item.show?.name,
    href: item.external_urls?.spotify,
  };
}

/** Siguiente modo de repetición, como en Spotify: lista, canción, apagado. */
export const nextRepeat = (state: "off" | "track" | "context") => (state === "off" ? "context" : state === "context" ? "track" : "off");

/** Posición estimada (ms): la última leída más lo que ha pasado si sigue sonando. */
export function estimatePosition(progressMs: number | null, fetchedAt: number, playing: boolean, durationMs: number, now: number) {
  const base = progressMs ?? 0;
  return Math.min(durationMs, playing ? base + Math.max(0, now - fetchedAt) : base);
}

/** Un reproductor de la casa (Home Assistant) que está sonando o en pausa. */
export type HomePlayer = {
  id: string;
  name: string;
  playing: boolean;
  title: string;
  artist: string;
  picture: string | null;
  duration: number | null;
  position: number | null;
  positionAt: string | null;
};

export type MusicSource = { kind: "youtube" } | { kind: "spotify" } | { kind: "home"; player: HomePlayer };

/**
 * Qué enseña el único mini reproductor: YouTube Music si está abierto (su vídeo debe verse),
 * luego lo que esté sonando (Spotify antes que la casa) y, si nada suena, lo último en pausa.
 */
export function pickSource({ youtube, spotify, spotifyPlaying, home }: { youtube: boolean; spotify: boolean; spotifyPlaying: boolean; home: HomePlayer[] }): MusicSource | null {
  if (youtube) return { kind: "youtube" };
  if (spotify && spotifyPlaying) return { kind: "spotify" };
  const playing = home.find((p) => p.playing);
  if (playing) return { kind: "home", player: playing };
  if (spotify) return { kind: "spotify" };
  return home[0] ? { kind: "home", player: home[0] } : null;
}
