"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { musicControl } from "@/lib/actions/music";
import { estimatePosition, toMediaTrack, type SpotifyItem } from "@/lib/music/tracks";

export type Playback = {
  is_playing: boolean;
  progress_ms: number | null;
  shuffle_state: boolean;
  repeat_state: "off" | "track" | "context";
  device: { id: string; name: string; type: string; volume_percent: number | null } | null;
  item: SpotifyItem | null;
  context: { uri: string; type: string } | null;
};
export type Device = { id: string; name: string; type: string; is_active: boolean; volume_percent: number | null };
type Command = Parameters<typeof musicControl>[0];

type SpotifyState = {
  enabled: boolean;
  loaded: boolean;
  playback: Playback | null;
  devices: Device[];
  queue: ReturnType<typeof toMediaTrack>[];
  error: string | null;
  /** Posición estimada en ms; avanza cada segundo mientras suena. */
  position: number;
  pending: boolean;
  webDevice: string | null;
  webMsg: string | null;
  run: (command: Command) => void;
  refresh: () => void;
  /** Cambia el estado al momento, antes de que Spotify confirme. */
  optimistic: (change: (p: Playback) => Playback) => void;
  skipLocal: () => void;
  startWebPlayer: () => void;
};

declare global {
  interface Window {
    onSpotifyWebPlaybackSDKReady?: () => void;
    Spotify?: {
      Player: new (o: { name: string; getOAuthToken: (cb: (t: string) => void) => void; volume?: number }) => {
        connect: () => Promise<boolean>;
        disconnect: () => void;
        addListener: (ev: string, cb: (x: { device_id?: string; message?: string }) => void) => void;
      };
    };
  }
}

const Ctx = createContext<SpotifyState | null>(null);
export const useSpotify = () => useContext(Ctx);

/**
 * Estado de Spotify para toda la app: lo usan el reproductor de Música y el mini reproductor fijo.
 * El reproductor dentro del navegador vive aquí, así que la música sigue al cambiar de página.
 */
export function SpotifyProvider({ enabled, children }: { enabled: boolean; children: React.ReactNode }) {
  const [playback, setPlayback] = useState<Playback | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [queue, setQueue] = useState<ReturnType<typeof toMediaTrack>[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [fetchedAt, setFetchedAt] = useState(0);
  const [now, setNow] = useState(0);
  const [pending, start] = useTransition();
  const [webDevice, setWebDevice] = useState<string | null>(null);
  const [webMsg, setWebMsg] = useState<string | null>(null);
  const playerRef = useRef<{ disconnect: () => void } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/musica/state", { cache: "no-store" }).catch(() => null);
    if (!r) return;
    const j = await r.json().catch(() => ({ error: "Respuesta no válida de Spotify" }));
    setLoaded(true);
    if (!r.ok) return setError(j.error ?? "Error con Spotify");
    setError(null);
    setPlayback(j.playback);
    setDevices(j.devices ?? []);
    setQueue(((j.queue ?? []) as SpotifyItem[]).filter((t) => t?.id).map(toMediaTrack));
    const at = Date.now();
    setFetchedAt(at);
    setNow(at);
  }, []);

  const refresh = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void load(), 450);
  }, [load]);

  useEffect(() => {
    if (!enabled) return;
    const first = setTimeout(() => void load(), 0);
    const poll = setInterval(() => document.visibilityState === "visible" && void load(), 5000);
    const back = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", back);
    return () => {
      clearTimeout(first);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", back);
    };
  }, [enabled, load]);

  // El reloj de la posición solo corre mientras suena.
  useEffect(() => {
    if (!playback?.is_playing) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [playback?.is_playing, playback?.item?.id]);

  useEffect(() => () => playerRef.current?.disconnect(), []);

  const run = useCallback(
    (command: Command) =>
      start(async () => {
        const r = await musicControl(command);
        if (r.error) setError(r.error);
        refresh();
      }),
    [refresh],
  );

  const optimistic = useCallback((change: (p: Playback) => Playback) => {
    setPlayback((p) => (p ? change(p) : p));
    const at = Date.now();
    setFetchedAt(at);
    setNow(at);
  }, []);

  // Al saltar, la siguiente de la cola pasa a sonar sin esperar a Spotify.
  const skipLocal = useCallback(() => {
    setQueue((q) => q.slice(1));
    setPlayback((p) => (p ? { ...p, progress_ms: 0 } : p));
    setFetchedAt(Date.now());
  }, []);

  const startWebPlayer = useCallback(() => {
    setWebMsg("Cargando el reproductor…");
    const boot = () => {
      const player = new window.Spotify!.Player({
        name: "Matrix",
        volume: 0.6,
        getOAuthToken: (cb) =>
          void fetch("/api/musica/token")
            .then((r) => r.json())
            .then((j) => cb(j.token)),
      });
      player.addListener("ready", ({ device_id }) => {
        setWebDevice(device_id ?? null);
        setWebMsg(null);
        if (device_id) run({ op: "transfer", deviceId: device_id, play: true });
      });
      player.addListener("account_error", () => setWebMsg("Reproducir dentro de Matrix requiere Spotify Premium."));
      player.addListener("initialization_error", ({ message }) => setWebMsg(message ?? "Tu navegador no puede reproducir Spotify aquí."));
      player.addListener("authentication_error", () => setWebMsg("Spotify rechazó la sesión; vuelve a conectar tu cuenta."));
      void player.connect();
      playerRef.current = player;
    };
    if (window.Spotify) return boot();
    window.onSpotifyWebPlaybackSDKReady = boot;
    const s = document.createElement("script");
    s.src = "https://sdk.scdn.co/spotify-player.js";
    document.body.appendChild(s);
  }, [run]);

  const position = playback?.item ? estimatePosition(playback.progress_ms, fetchedAt, playback.is_playing, playback.item.duration_ms, now) : 0;

  const value = useMemo<SpotifyState>(
    () => ({ enabled, loaded, playback, devices, queue, error, position, pending, webDevice, webMsg, run, refresh, optimistic, skipLocal, startWebPlayer }),
    [enabled, loaded, playback, devices, queue, error, position, pending, webDevice, webMsg, run, refresh, optimistic, skipLocal, startWebPlayer],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
