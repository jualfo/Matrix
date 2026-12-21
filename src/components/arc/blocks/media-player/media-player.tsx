"use client";

import { useState, type CSSProperties } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume2, VolumeX } from "lucide-react";
import { motionTokens } from "../../lib/motion-tokens";
import styles from "./media-player.module.css";

/** Matrix: el bloque Pro «Media player» controlado desde fuera (en Matrix, por Spotify). */
export interface MediaTrack {
  id: string;
  title: string;
  artist: string;
  /** Segundos. */
  length: number;
  cover?: string;
  coverAlt?: string;
  href?: string;
}

export interface MediaPlayerProps {
  track: MediaTrack | null;
  /** Lo que sonará después. */
  queue: MediaTrack[];
  playing: boolean;
  /** Segundos. */
  position: number;
  /** 0 a 1, o null si el dispositivo no deja cambiarlo. */
  volume: number | null;
  shuffle?: boolean;
  repeat?: "off" | "track" | "context";
  busy?: boolean;
  /** Bajo el título, como «Sonando en iPhone». */
  source?: string;
  emptyText?: string;
  onToggle: () => void;
  onSkip: (direction: -1 | 1) => void;
  onSeek: (seconds: number) => void;
  onVolume: (volume: number) => void;
  onPick: (track: MediaTrack, index: number) => void;
  onShuffle?: () => void;
  onRepeat?: () => void;
}

const standardEase = [...motionTokens.ease.standard] as [number, number, number, number];

function format(seconds: number) { const safe = Number.isFinite(seconds) ? Math.floor(seconds) : 0; return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`; }

export function MediaPlayerBlock({ track, queue, playing, position: positionProp, volume: volumeProp, shuffle, repeat = "off", busy, source, emptyText = "Nada sonando", onToggle, onSkip, onSeek, onVolume, onPick, onShuffle, onRepeat }: MediaPlayerProps) {
  const reduce = useReducedMotion();
  // Mientras arrastras, la barra sigue al dedo; al soltar manda el valor.
  const [dragging, setDragging] = useState<number | null>(null);
  const [volumeDrag, setVolumeDrag] = useState<number | null>(null);
  const [previousVolume, setPreviousVolume] = useState(.7);
  const length = track?.length || 1;
  const position = dragging ?? Math.min(positionProp, length);
  const volume = volumeDrag ?? volumeProp ?? 0;
  const ready = !!track && !busy;
  function toggleMute() { if (volume > 0) { setPreviousVolume(volume); onVolume(0); } else onVolume(previousVolume || .7); }
  const list = track ? [track, ...queue] : queue;
  const trackIndex = track ? 0 : -1;

  const motionEnabled = !reduce;
  const transition = motionEnabled ? motionTokens.spring.morph : { duration: 0 };
  const progress = Math.min(1, position / length) * 100;
  const cover = track?.cover ? { id: track.id, src: track.cover, alt: track.coverAlt ?? track.title } : null;

  return <section className={styles.player} aria-label="Reproductor">
    <div className={styles.cover}>
      <AnimatePresence initial={false}>
        {cover && <motion.div key={cover.id} className={styles.coverImage} initial={motionEnabled ? { opacity: 0 } : false} animate={{ opacity: 1 }} exit={motionEnabled ? { opacity: 0 } : undefined} transition={{ duration: motionEnabled ? motionTokens.duration.standard : 0, ease: standardEase }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- carátulas de Spotify */}
          <img src={cover.src} alt={cover.alt} />
        </motion.div>}
      </AnimatePresence>
    </div>
    <div className={styles.nowPlaying}>
      <div className={styles.titleClip}><AnimatePresence mode="popLayout" initial={false}><motion.div key={track?.id ?? "nada"} initial={motionEnabled ? { opacity: 0, y: 4 } : false} animate={{ opacity: 1, y: 0 }} exit={motionEnabled ? { opacity: 0, y: -4 } : { opacity: 0 }} transition={motionEnabled ? motionTokens.spring.snappy : { duration: 0 }}><h2>{track?.href ? <a href={track.href} target="_blank" rel="noreferrer">{track.title}</a> : track?.title ?? emptyText}</h2><p>{track ? [track.artist, source].filter(Boolean).join(" · ") : source}</p></motion.div></AnimatePresence></div>
      <div className={styles.transport}>
        {onShuffle && <button type="button" onClick={onShuffle} aria-label="Aleatorio" aria-pressed={!!shuffle} data-on={shuffle || undefined}><Shuffle size={16}/></button>}
        <button type="button" onClick={() => onSkip(-1)} disabled={!ready} aria-label="Anterior"><SkipBack size={18} fill="currentColor"/></button>
        <button className={styles.playButton} type="button" onClick={onToggle} disabled={!ready} aria-label={playing ? "Pausar" : "Reproducir"}>{motionEnabled ? <AnimatePresence mode="popLayout" initial={false}><motion.span key={playing ? "pause" : "play"} className={styles.playIcon} initial={{ opacity: 0, scale: .6, filter: "blur(2px)" }} animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }} exit={{ opacity: 0, scale: .6, filter: "blur(2px)" }} transition={{ duration: motionTokens.duration.fast, ease: standardEase }}>{playing ? <Pause size={20} fill="currentColor"/> : <Play size={20} fill="currentColor"/>}</motion.span></AnimatePresence> : playing ? <Pause size={20} fill="currentColor"/> : <Play size={20} fill="currentColor"/>}</button>
        <button type="button" onClick={() => onSkip(1)} disabled={!ready} aria-label="Siguiente"><SkipForward size={18} fill="currentColor"/></button>
        {onRepeat && <button type="button" onClick={onRepeat} aria-label={repeat === "track" ? "Repetir canción" : repeat === "context" ? "Repetir lista" : "Repetir"} aria-pressed={repeat !== "off"} data-on={repeat !== "off" || undefined}>{repeat === "track" ? <Repeat1 size={16}/> : <Repeat size={16}/>}</button>}
      </div>
    </div>
    <div className={styles.timeline}><span>{format(position)}</span><input className={styles.range} style={{ "--fill": `${progress}%` } as CSSProperties} type="range" min={0} max={length} step={1} value={position} disabled={!track} onChange={(event) => setDragging(Number(event.target.value))} onPointerUp={() => { if (dragging !== null) { onSeek(dragging); setDragging(null); } }} onKeyUp={() => { if (dragging !== null) { onSeek(dragging); setDragging(null); } }} aria-label={`Posición en ${track?.title ?? "la canción"}`} aria-valuetext={`${format(position)} de ${format(length)}`}/><span>{track ? format(length) : "0:00"}</span></div>
    <div className={styles.queueHead}><h3>{queue.length ? "A continuación" : "Cola vacía"}</h3>{volumeProp !== null && <div className={styles.volume}><button type="button" onClick={toggleMute} aria-label={volume ? "Silenciar" : "Quitar silencio"}>{volume ? <Volume2 size={16}/> : <VolumeX size={16}/>}</button><input className={styles.range} style={{ "--fill": `${volume * 100}%` } as CSSProperties} type="range" min={0} max={1} step={.01} value={volume} onChange={(event) => setVolumeDrag(Number(event.target.value))} onPointerUp={() => { if (volumeDrag !== null) { onVolume(volumeDrag); setVolumeDrag(null); } }} onKeyUp={() => { if (volumeDrag !== null) { onVolume(volumeDrag); setVolumeDrag(null); } }} aria-label="Volumen" aria-valuetext={`${Math.round(volume * 100)}%`}/></div>}</div>
    <ul className={styles.queue}>{list.slice(0, 12).map((item, index) => { const current = index === trackIndex; return <li key={`${item.id}-${index}`}><button type="button" className={styles.track} data-current={current} onClick={() => (current ? onToggle() : onPick(item, index - (track ? 1 : 0)))} aria-label={`${current && playing ? "Pausar" : "Reproducir"} ${item.title}`} aria-current={current ? "true" : undefined}>{current && <motion.span className={styles.selectionRail} layoutId="media-player-selection" transition={transition} aria-hidden="true"/>}<span className={styles.trackTitle}>{item.title}<span className={styles.trackArtist}>{item.artist}</span></span><span className={styles.trackStatus}>{current && playing ? <span className={styles.bars} data-reduce={reduce ? "true" : undefined} aria-label="Sonando"><i/><i/><i/></span> : format(item.length)}</span></button></li>; })}</ul>
  </section>;
}

export default MediaPlayerBlock;
