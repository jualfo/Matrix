"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { ListMusic, Pause, Play, SkipBack, SkipForward, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type YtItem = { id: string; title: string; channel: string; thumb: string | null };
type Ctx = { play: (queue: YtItem[], index?: number) => void; current: YtItem | null; playing: boolean };
const YtCtx = createContext<Ctx>({ play: () => {}, current: null, playing: false });
export const useYt = () => useContext(YtCtx);

type YTPlayer = { loadVideoById: (id: string) => void; playVideo: () => void; pauseVideo: () => void; destroy: () => void };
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
  const [queue, setQueue] = useState<YtItem[]>([]);
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [showQueue, setShowQueue] = useState(false);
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
      <div className={cn("fixed bottom-4 right-4 z-40 w-[356px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-border bg-popover shadow-2xl", !current && "pointer-events-none invisible")} aria-label="Reproductor de YouTube Music">
        <div ref={box} className="aspect-video w-full bg-black" />
        {current && (
          <div className="grid gap-2 p-3">
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium">{current.title}</p>
              <p className="truncate text-xs text-muted-foreground">
                {current.channel}
                {queue.length > 1 ? ` · ${idx + 1} de ${queue.length}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button onClick={() => idx > 0 && setIdx(idx - 1)} disabled={idx === 0} className="rounded-full p-2 hover:bg-accent disabled:opacity-30" aria-label="Anterior">
                <SkipBack className="size-4" />
              </button>
              <button onClick={() => (playing ? player.current?.pauseVideo() : player.current?.playVideo())} className="grid size-9 place-items-center rounded-full bg-red-600 text-white hover:bg-red-500" aria-label={playing ? "Pausar" : "Reproducir"}>
                {playing ? <Pause className="size-4" /> : <Play className="ml-0.5 size-4" />}
              </button>
              <button onClick={() => next.current()} disabled={idx + 1 >= queue.length} className="rounded-full p-2 hover:bg-accent disabled:opacity-30" aria-label="Siguiente">
                <SkipForward className="size-4" />
              </button>
              <div className="ml-auto flex gap-0.5 text-muted-foreground">
                {queue.length > 1 && (
                  <button onClick={() => setShowQueue((v) => !v)} className="rounded p-1.5 hover:bg-accent" aria-label="Cola">
                    <ListMusic className="size-4" />
                  </button>
                )}
                <button onClick={close} className="rounded p-1.5 hover:bg-accent" aria-label="Cerrar reproductor">
                  <X className="size-4" />
                </button>
              </div>
            </div>
            {showQueue && (
              <ol className="max-h-56 overflow-y-auto border-t border-border pt-2">
                {queue.map((q, i) => (
                  <li key={`${q.id}-${i}`}>
                    <button onClick={() => setIdx(i)} className={cn("flex w-full gap-2 rounded px-1.5 py-1 text-left text-xs hover:bg-accent", i === idx && "text-red-400")}>
                      <span className="w-5 shrink-0 text-right tabular-nums text-muted-foreground">{i + 1}</span>
                      <span className="truncate">{q.title}</span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </div>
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
