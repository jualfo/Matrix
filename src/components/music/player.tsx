"use client";
import { useState, useTransition } from "react";
import { Laptop, Loader2, Play, Smartphone, Speaker, Tv } from "lucide-react";
import { musicControl } from "@/lib/actions/music";
import { MediaPlayerBlock } from "@/components/arc/blocks/media-player/media-player";
import { useSpotify } from "@/components/music/spotify-provider";
import { nextRepeat, toMediaTrack } from "@/lib/music/tracks";
import { cn } from "@/lib/utils";

const DEV_ICON: Record<string, React.ComponentType<{ className?: string }>> = { Computer: Laptop, Smartphone, Speaker, TV: Tv, CastVideo: Tv };

/** Reproductor de Música: el bloque Pro «Media player» con lo que suena en Spotify, la cola y los dispositivos. */
export function MusicPlayer() {
  const spotify = useSpotify();
  if (!spotify?.loaded) return <div className="grid h-72 place-items-center"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>;
  const { playback: pb, devices, queue, error, position, pending, run, optimistic, skipLocal, webDevice, webMsg, startWebPlayer } = spotify;
  const track = pb?.item ? toMediaTrack(pb.item) : null;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="grid content-start gap-2">
        <MediaPlayerBlock
          track={track}
          queue={queue}
          playing={!!pb?.is_playing}
          position={position / 1000}
          volume={pb?.device?.volume_percent != null ? pb.device.volume_percent / 100 : null}
          shuffle={pb?.shuffle_state}
          repeat={pb?.repeat_state}
          busy={pending && !pb}
          source={pb?.device ? `Sonando en ${pb.device.name}` : "Sin reproducción activa"}
          emptyText="Nada sonando"
          onToggle={() => {
            optimistic((p) => ({ ...p, is_playing: !p.is_playing, progress_ms: position }));
            run(pb?.is_playing ? { op: "pause" } : { op: "play" });
          }}
          onSkip={(d) => {
            if (d > 0) skipLocal();
            run({ op: d > 0 ? "next" : "previous" });
          }}
          onSeek={(s) => {
            optimistic((p) => ({ ...p, progress_ms: Math.round(s * 1000) }));
            run({ op: "seek", ms: Math.round(s * 1000) });
          }}
          onVolume={(v) => {
            optimistic((p) => (p.device ? { ...p, device: { ...p.device, volume_percent: Math.round(v * 100) } } : p));
            run({ op: "volume", percent: Math.round(v * 100) });
          }}
          onPick={(t, index) => {
            const uri = queue[index]?.uri;
            if (!uri) return;
            run(pb?.context?.uri ? { op: "play", contextUri: pb.context.uri, offsetUri: uri } : { op: "play", uris: [uri, ...queue.slice(index + 1).map((q) => q.uri)] });
          }}
          onShuffle={() => {
            optimistic((p) => ({ ...p, shuffle_state: !p.shuffle_state }));
            run({ op: "shuffle", state: !pb?.shuffle_state });
          }}
          onRepeat={() => {
            const state = nextRepeat(pb?.repeat_state ?? "off");
            optimistic((p) => ({ ...p, repeat_state: state }));
            run({ op: "repeat", state });
          }}
        />
        {error && <p className="text-xs text-warning">{error}</p>}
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
  const spotify = useSpotify();
  return (
    <span className="inline-flex items-center gap-2">
      <button
        onClick={() =>
          start(async () => {
            const r = await musicControl({ op: "play", contextUri, uris, offset });
            setErr(r.error ?? null);
            spotify?.refresh();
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
