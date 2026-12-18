"use client";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Laptop, Loader2, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Smartphone, Speaker, Tv, Volume2 } from "lucide-react";
import { musicControl } from "@/lib/actions/music";
import { cn } from "@/lib/utils";

type Track = { id: string; uri: string; name: string; duration_ms: number; artists: { name: string }[]; album: { name: string; images: { url: string; width?: number }[] }; external_urls?: { spotify?: string } };
type Playback = { is_playing: boolean; progress_ms: number | null; shuffle_state: boolean; repeat_state: "off" | "track" | "context"; device: { id: string; name: string; type: string; volume_percent: number | null } | null; item: Track | null };
type Device = { id: string; name: string; type: string; is_active: boolean; volume_percent: number | null };

const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;
const DEV_ICON: Record<string, React.ComponentType<{ className?: string }>> = { Computer: Laptop, Smartphone, Speaker, TV: Tv, CastVideo: Tv };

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

/** Reproductor: lo que suena en cualquier dispositivo, con controles, y opción de reproducir dentro de Matrix. */
export function MusicPlayer() {
  const [pb, setPb] = useState<Playback | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [progress, setProgress] = useState(0);
  const [pending, start] = useTransition();
  const [webDevice, setWebDevice] = useState<string | null>(null);
  const [webMsg, setWebMsg] = useState<string | null>(null);
  const playerRef = useRef<{ disconnect: () => void } | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/musica/state", { cache: "no-store" }).catch(() => null);
    if (!r) return;
    const j = await r.json();
    setLoaded(true);
    if (!r.ok) return setError(j.error);
    setError(null);
    setPb(j.playback);
    setDevices(j.devices);
    setProgress(j.playback?.progress_ms ?? 0);
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const poll = setInterval(() => document.visibilityState === "visible" && void load(), 5000);
    return () => {
      clearTimeout(first);
      clearInterval(poll);
    };
  }, [load]);

  // La barra avanza sola entre consultas.
  useEffect(() => {
    if (!pb?.is_playing) return;
    const t = setInterval(() => setProgress((p) => p + 1000), 1000);
    return () => clearInterval(t);
  }, [pb?.is_playing, pb?.item?.id]);

  useEffect(() => () => playerRef.current?.disconnect(), []);

  const run = (a: Parameters<typeof musicControl>[0]) =>
    start(async () => {
      const r = await musicControl(a);
      if (r.error) setError(r.error);
      setTimeout(load, 400);
    });

  const startWebPlayer = () => {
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
  };

  if (!loaded) return <div className="grid h-72 place-items-center"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>;

  const t = pb?.item;
  const cover = t?.album.images.slice().sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]?.url;
  const dur = t?.duration_ms ?? 1;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="grid gap-5 rounded-2xl border border-border bg-gradient-to-br from-emerald-500/10 via-card to-card p-5 sm:grid-cols-[14rem_1fr]">
        {/* eslint-disable-next-line @next/next/no-img-element -- carátulas de Spotify */}
        {cover ? <img src={cover} alt={t?.album.name ?? ""} className="aspect-square w-full rounded-xl object-cover shadow-xl" /> : <div className="grid aspect-square w-full place-items-center rounded-xl bg-muted text-sm text-muted-foreground">Nada sonando</div>}
        <div className="flex min-w-0 flex-col justify-center gap-4">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">{pb?.device ? `Sonando en ${pb.device.name}` : "Sin reproducción activa"}</p>
            {t?.external_urls?.spotify ? (
              <a href={t.external_urls.spotify} target="_blank" rel="noreferrer" className="block truncate text-2xl font-semibold hover:underline">
                {t.name}
              </a>
            ) : (
              <p className="truncate text-2xl font-semibold">{t?.name ?? "—"}</p>
            )}
            <p className="truncate text-sm text-muted-foreground">{t ? `${t.artists.map((a) => a.name).join(", ")} · ${t.album.name}` : "Elige una playlist o pon algo en Spotify"}</p>
          </div>
          <div className="grid gap-1">
            <input
              type="range"
              min={0}
              max={dur}
              value={Math.min(progress, dur)}
              onChange={(e) => setProgress(Number(e.target.value))}
              onPointerUp={(e) => run({ op: "seek", ms: Number((e.target as HTMLInputElement).value) })}
              disabled={!t}
              className="w-full accent-emerald-500"
              aria-label="Posición"
            />
            <div className="flex justify-between text-[11px] tabular-nums text-muted-foreground">
              <span>{mmss(Math.min(progress, dur))}</span>
              <span>{t ? mmss(dur) : "0:00"}</span>
            </div>
          </div>
          <div className="flex items-center justify-center gap-2">
            <button onClick={() => run({ op: "shuffle", state: !pb?.shuffle_state })} className={cn("rounded-full p-2", pb?.shuffle_state ? "text-emerald-400" : "text-muted-foreground")} aria-label="Aleatorio">
              <Shuffle className="size-4" />
            </button>
            <button onClick={() => run({ op: "previous" })} className="rounded-full p-2 hover:bg-accent" aria-label="Anterior">
              <SkipBack className="size-5" />
            </button>
            <button onClick={() => run(pb?.is_playing ? { op: "pause" } : { op: "play" })} className="grid size-12 place-items-center rounded-full bg-emerald-500 text-black hover:bg-emerald-400" aria-label={pb?.is_playing ? "Pausar" : "Reproducir"}>
              {pending ? <Loader2 className="size-5 animate-spin" /> : pb?.is_playing ? <Pause className="size-5" /> : <Play className="ml-0.5 size-5" />}
            </button>
            <button onClick={() => run({ op: "next" })} className="rounded-full p-2 hover:bg-accent" aria-label="Siguiente">
              <SkipForward className="size-5" />
            </button>
            <button
              onClick={() => run({ op: "repeat", state: pb?.repeat_state === "off" ? "context" : pb?.repeat_state === "context" ? "track" : "off" })}
              className={cn("rounded-full p-2", pb?.repeat_state !== "off" ? "text-emerald-400" : "text-muted-foreground")}
              aria-label="Repetir"
            >
              {pb?.repeat_state === "track" ? <Repeat1 className="size-4" /> : <Repeat className="size-4" />}
            </button>
          </div>
          {pb?.device?.volume_percent != null && (
            <div className="flex items-center gap-2">
              <Volume2 className="size-4 text-muted-foreground" />
              <input type="range" min={0} max={100} defaultValue={pb.device.volume_percent} key={pb.device.id} onPointerUp={(e) => run({ op: "volume", percent: Number((e.target as HTMLInputElement).value) })} className="flex-1 accent-emerald-500" aria-label="Volumen" />
            </div>
          )}
          {error && <p className="text-xs text-warning">{error}</p>}
        </div>
      </div>

      <div className="grid content-start gap-2 rounded-2xl border border-border bg-card p-3">
        <p className="text-xs font-medium text-muted-foreground">Dispositivos</p>
        {devices.map((d) => {
          const Icon = DEV_ICON[d.type] ?? Speaker;
          return (
            <button key={d.id} onClick={() => run({ op: "transfer", deviceId: d.id, play: true })} className={cn("flex items-center gap-2 rounded-lg px-2 py-2 text-left text-[13px] hover:bg-accent", d.is_active && "bg-emerald-500/15 text-emerald-300")}>
              <Icon className="size-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate">{d.name}</span>
              {d.is_active && <span className="text-[10px]">activo</span>}
            </button>
          );
        })}
        {!devices.length && <p className="text-xs text-muted-foreground">Abre Spotify en tu teléfono, computadora o Alexa para verlo aquí.</p>}
        {!webDevice && (
          <button onClick={startWebPlayer} className="mt-1 rounded-lg border border-dashed border-border px-2 py-2 text-xs text-muted-foreground hover:bg-accent">
            Reproducir en Matrix (este navegador)
          </button>
        )}
        {webMsg && <p className="text-xs text-muted-foreground">{webMsg}</p>}
      </div>
    </div>
  );
}

/** Botón que reproduce una playlist, un álbum o canciones. */
export function PlayButton({ contextUri, uris, offset, label, className }: { contextUri?: string; uris?: string[]; offset?: number; label?: string; className?: string }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-2">
      <button
        onClick={() =>
          start(async () => {
            const r = await musicControl({ op: "play", contextUri, uris, offset });
            setErr(r.error ?? null);
          })
        }
        className={cn("inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-3 py-1.5 text-xs font-medium text-black hover:bg-emerald-400", className)}
        aria-label={label ?? "Reproducir"}
      >
        {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3.5" />} {label}
      </button>
      {err && <span className="text-xs text-warning">{err}</span>}
    </span>
  );
}
