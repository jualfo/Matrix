"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Play, X } from "lucide-react";
import { NowPlaying, type NowPlayingTrack } from "@/components/arc/now-playing/now-playing";
import { cn } from "@/lib/utils";
import { usePathname } from "next/navigation";
import { dockPosition } from "@/lib/music/dock";

export type YtItem = { id: string; title: string; channel: string; thumb: string | null };
type Ctx = { play: (queue: YtItem[], index?: number) => void; current: YtItem | null; playing: boolean };
const YtCtx = createContext<Ctx>({ play: () => {}, current: null, playing: false });
export const useYt = () => useContext(YtCtx);

type YTPlayer = { loadVideoById: (id: string) => void; playVideo: () => void; pauseVideo: () => void; destroy: () => void; getCurrentTime?: () => number; getDuration?: () => number; seekTo?: (s: number, allowSeekAhead: boolean) => void };

const BLANK = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'/%3E";
declare global {
  interface Window {
    YT?: { Player: new (el: HTMLElement, o: Record<string, unknown>) => YTPlayer; PlayerState: Record<string, number> };
    onYouTubeIframeAPIReady?: () => void;
  }
}

function loadApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  return new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      document.body.appendChild(s);
    }
  });
}

/**
 * Reproductor de YouTube Music que vive en el layout: sigue sonando mientras navegas por Matrix.
 * Usa el reproductor oficial de YouTube (visible, como piden sus condiciones).
 */
export function YtProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [queue, setQueue] = useState<YtItem[]>([]);
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [durations, setDurations] = useState<Record<string, number>>({});
  const box = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const next = useRef<() => void>(() => {});

  const current = queue[idx] ?? null;

  useEffect(() => {
    next.current = () => {
      if (idx + 1 < queue.length) setIdx(idx + 1);
      else setPlaying(false);
    };
  }, [idx, queue.length]);

  // Crea el reproductor la primera vez y cambia de vídeo al cambiar la canción.
  useEffect(() => {
    if (!current) return;
    let cancelled = false;
    void loadApi().then(() => {
      if (cancelled || !box.current) return;
      if (player.current) return player.current.loadVideoById(current.id);
      const mount = document.createElement("div");
      box.current.appendChild(mount);
      player.current = new window.YT!.Player(mount, {
        videoId: current.id,
        width: "100%",
        height: "100%",
        playerVars: { autoplay: 1, playsinline: 1, rel: 0, modestbranding: 1 },
        events: {
          onStateChange: (e: { data: number }) => {
            if (e.data === 0) next.current();
            if (e.data === 1) setPlaying(true);
            if (e.data === 2) setPlaying(false);
          },
        },
      });
    });
    return () => {
      cancelled = true;
    };
  }, [current]);

  // Posición y duración reales del vídeo para el mini reproductor.
  useEffect(() => {
    if (!current) return;
    const t = setInterval(() => {
      const p = player.current;
      if (!p?.getCurrentTime) return;
      setTime(p.getCurrentTime() || 0);
      const d = p.getDuration?.() || 0;
      if (d > 0) setDurations((all) => (all[current.id] === d ? all : { ...all, [current.id]: d }));
    }, 500);
    return () => clearInterval(t);
  }, [current]);

  const play = useCallback((q: YtItem[], i = 0) => {
    setQueue(q);
    setIdx(i);
  }, []);

  const close = () => {
    player.current?.destroy();
    player.current = null;
    if (box.current) box.current.innerHTML = "";
    setQueue([]);
    setPlaying(false);
  };

  return (
    <YtCtx.Provider value={{ play, current, playing }}>
      {children}
      {/* El vídeo queda visible, como piden las condiciones de YouTube; los controles son el bloque Pro «Now playing». */}
      <div className={cn(dockPosition(pathname), "grid justify-items-end gap-2", !current && "invisible")} aria-label="Reproductor de YouTube Music">
        <div className="pointer-events-auto relative w-full overflow-hidden rounded-xl border border-border bg-black shadow-2xl">
          <div ref={box} className="aspect-video w-full" />
          {current && (
            <button onClick={close} className="absolute right-1.5 top-1.5 grid size-7 place-items-center rounded-full bg-black/60 text-white hover:bg-black/80" aria-label="Cerrar reproductor">
              <X className="size-4" />
            </button>
          )}
        </div>
        {current && (
          <NowPlaying
            dock
            className="w-full"
            label="Sonando en YouTube Music"
            tracks={queue.map((q): NowPlayingTrack => ({ id: `${q.id}`, title: q.title, artist: q.channel, duration: durations[q.id] || 3600, artwork: q.thumb ?? BLANK, artworkAlt: q.title }))}
            index={idx}
            playing={playing}
            currentTime={time}
            onPlayingChange={(next) => {
              setPlaying(next);
              if (next) player.current?.playVideo();
              else player.current?.pauseVideo();
            }}
            onSeek={(seconds) => {
              player.current?.seekTo?.(seconds, true);
              setTime(seconds);
            }}
            onSkip={(direction, auto) => {
              // Al acabar el vídeo, YouTube avisa y pasa a la siguiente él solo.
              if (auto) return;
              if (direction > 0) next.current();
              else if (idx > 0) setIdx(idx - 1);
              else player.current?.seekTo?.(0, true);
            }}
          />
        )}
      </div>
    </YtCtx.Provider>
  );
}

/** Reproduce una lista (desde la posición indicada) en el reproductor de Matrix. */
export function YtPlay({ queue, index = 0, label, className }: { queue: YtItem[]; index?: number; label?: string; className?: string }) {
  const { play, current, playing } = useYt();
  const isThis = current?.id === queue[index]?.id && playing;
  return (
    <button onClick={() => play(queue, index)} className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-500", className)} aria-label={label ?? "Reproducir"}>
      <Play className="size-3.5" /> {isThis ? "Sonando" : label}
    </button>
  );
}
