import { describe, expect, it } from "vitest";
import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { estimatePosition, nextRepeat, pickSource, toMediaTrack, type HomePlayer } from "@/lib/music/tracks";
import { MediaPlayerBlock } from "@/components/arc/blocks/media-player/media-player";
import { NowPlaying } from "@/components/arc/now-playing/now-playing";

const song = {
  id: "s1",
  uri: "spotify:track:s1",
  name: "Ojalá",
  duration_ms: 213_400,
  artists: [{ name: "Silvio Rodríguez" }],
  album: { name: "Al final de este viaje", images: [{ url: "a-64.jpg", width: 64 }, { url: "a-640.jpg", width: 640 }] },
  external_urls: { spotify: "https://open.spotify.com/track/s1" },
};
const noop = () => {};

describe("música: datos de Spotify", () => {
  it("pista: título, artistas, segundos y la carátula más grande", () => {
    expect(toMediaTrack(song)).toMatchObject({ id: "s1", title: "Ojalá", artist: "Silvio Rodríguez", length: 213, cover: "a-640.jpg", href: "https://open.spotify.com/track/s1" });
  });

  it("episodio de podcast: el programa hace de artista", () => {
    const ep = toMediaTrack({ id: "e1", uri: "spotify:episode:e1", name: "Capítulo 3", duration_ms: 1_800_000, show: { name: "Mi podcast" }, images: [{ url: "p.jpg", width: 300 }] });
    expect(ep).toMatchObject({ artist: "Mi podcast", cover: "p.jpg" });
  });

  it("la posición avanza solo mientras suena y no pasa del final", () => {
    expect(estimatePosition(10_000, 1_000, true, 200_000, 4_000)).toBe(13_000);
    expect(estimatePosition(10_000, 1_000, false, 200_000, 4_000)).toBe(10_000);
    expect(estimatePosition(199_000, 0, true, 200_000, 9_000)).toBe(200_000);
  });

  it("repetir sigue el ciclo de Spotify", () => {
    expect([nextRepeat("off"), nextRepeat("context"), nextRepeat("track")]).toEqual(["context", "track", "off"]);
  });
});

describe("música: bloques", () => {
  it("Media player muestra la canción real, la cola y los controles en español", () => {
    const t = toMediaTrack(song);
    const out = html(
      h(MediaPlayerBlock, {
        track: t,
        queue: [{ ...t, id: "s2", title: "Pequeña serenata diurna" }],
        playing: true,
        position: 30,
        volume: 0.5,
        shuffle: true,
        source: "Sonando en iPhone",
        onToggle: noop, onSkip: noop, onSeek: noop, onVolume: noop, onPick: noop, onShuffle: noop, onRepeat: noop,
      }),
    );
    expect(out).toContain("Ojalá");
    expect(out).toContain("Pequeña serenata diurna");
    expect(out).toContain("Sonando en iPhone");
    expect(out).toContain("A continuación");
    expect(out).toMatch(/aria-label="Pausar"/);
    expect(out).not.toMatch(/Arc Sessions|Original loop|Morning tide|Previous track/);
  });

  it("sin nada sonando lo dice y no deja tocar", () => {
    const out = html(h(MediaPlayerBlock, { track: null, queue: [], playing: false, position: 0, volume: null, onToggle: noop, onSkip: noop, onSeek: noop, onVolume: noop, onPick: noop }));
    expect(out).toContain("Nada sonando");
    expect(out).toContain("Cola vacía");
  });

  it("Now playing en modo fijo, en español", () => {
    const out = html(h(NowPlaying, { dock: true, label: "Sonando en Spotify", tracks: [{ id: "s1", title: "Ojalá", artist: "Silvio Rodríguez", duration: 213, artwork: "a.jpg" }], index: 0, playing: false }));
    expect(out).toContain('data-dock="true"');
    expect(out).toContain("Sonando en Spotify");
    expect(out).toContain("Abrir el reproductor: Ojalá, de Silvio Rodríguez");
    expect(out).not.toMatch(/Next track|Expand player/);
  });
});

describe("música: un solo mini reproductor", () => {
  const alexa: HomePlayer = { id: "media_player.echo", name: "Echo cocina", playing: true, title: "Bachata", artist: "Juan Luis Guerra", picture: null, duration: 240, position: 12, positionAt: null };
  const paused = { ...alexa, id: "media_player.tv", playing: false };

  it("YouTube Music manda: su vídeo tiene que verse", () => {
    expect(pickSource({ youtube: true, spotify: true, spotifyPlaying: true, home: [alexa] })).toEqual({ kind: "youtube" });
  });
  it("después, lo que suena: Spotify antes que la casa", () => {
    expect(pickSource({ youtube: false, spotify: true, spotifyPlaying: true, home: [alexa] })).toEqual({ kind: "spotify" });
    expect(pickSource({ youtube: false, spotify: true, spotifyPlaying: false, home: [paused, alexa] })).toEqual({ kind: "home", player: alexa });
  });
  it("si nada suena, lo último en pausa; si no hay nada, no se muestra", () => {
    expect(pickSource({ youtube: false, spotify: false, spotifyPlaying: false, home: [paused] })).toEqual({ kind: "home", player: paused });
    expect(pickSource({ youtube: false, spotify: false, spotifyPlaying: false, home: [] })).toBeNull();
  });
});

describe("música: YouTube solo con Now playing", () => {
  it("Now playing abierto ofrece cerrar el reproductor", () => {
    const out = html(h(NowPlaying, { dock: true, defaultExpanded: true, onClose: noop, tracks: [{ id: "v1", title: "Vivir mi vida", artist: "Marc Anthony", duration: 250, artwork: "t.jpg" }], index: 0, playing: true }));
    expect(out).toContain("Cerrar el reproductor");
  });
});
