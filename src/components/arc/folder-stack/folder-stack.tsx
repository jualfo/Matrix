"use client";

import { Button } from "../button/button";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { Transition } from "motion/react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "../lib/icons";
import { motionTokensV2 as motionTokens } from "../lib/motion-tokens";
import styles from "./folder-stack.module.css";

export interface FolderStackItem {
  id: string;
  src: string;
  alt: string;
  /** File name shown under the preview. */
  title?: string;
}

/**
 * A folder whose files live inside it. Photos peek over the rim while it is closed; hover or click and the front flap falls
 * open while the files rise and fan out like a hand of cards. Click a file and it flies to the middle
 * as a preview, then flies back into the hand. Close the folder and every file tucks back in behind the flap.
 */
export interface FolderStackProps {
  /** Files in the folder. The first five are fanned; the count shows every file. */
  items: FolderStackItem[];
  /** Folder name. */
  label: string;
  /** Controlled open state. */
  open?: boolean;
  /** Initial open state when uncontrolled. */
  defaultOpen?: boolean;
  /** Called when hover, click, or Escape asks to open or close. */
  onOpenChange?: (open: boolean) => void;
  /** Open while a mouse rests on the folder. Touch and keyboard always use click. */
  openOnHover?: boolean;
  /** Called when a file is opened as a preview. */
  onPreview?: (item: FolderStackItem | null) => void;
  /** Most files fanned at once. */
  maxVisible?: number;
  className?: string;
  style?: CSSProperties;
}

const CARD_W = 200, CARD_H = 250;
const FRONT_H = 108, LABEL_H = 52;
const subscribe = () => () => {};
const { spring, duration, ease } = motionTokens;

function useReducedFlag() {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  return !!useReducedMotion() && hydrated;
}

type Pose = { x: number; y: number; rotate: number; scale: number };

function closedPose(i: number, n: number): Pose {
  const mid = (n - 1) / 2, d = i - mid;
  const scale = .44;
  // Tops peek 10 to 20px over the rim, the middle file highest, like papers pushed down unevenly.
  const peek = 20 - Math.abs(d) * 4;
  return { x: d * 12, y: CARD_H * scale / 2 - peek, rotate: d * 4, scale };
}

function openPose(i: number, n: number, k: number): Pose {
  const mid = (n - 1) / 2, d = i - mid;
  const spread = Math.min(13, 56 / Math.max(1, n - 1));
  const angle = (d * spread) * Math.PI / 180;
  const radius = 320 * k, lift = 146 * k;
  const scale = .5 * k;
  return { x: Math.sin(angle) * radius, y: -lift + radius * (1 - Math.cos(angle)), rotate: angle * 180 / Math.PI, scale };
}

export function FolderStack({
  items,
  label,
  open,
  defaultOpen = false,
  onOpenChange,
  openOnHover = true,
  onPreview,
  maxVisible = 5,
  className,
  style,
}: FolderStackProps) {
  const reduced = useReducedFlag();
  const listId = useId();
  const titleId = useId();
  const [inner, setInner] = useState(defaultOpen);
  const isOpen = open ?? inner;
  const [preview, setPreview] = useState<number | null>(null);
  const [returning, setReturning] = useState<number | null>(null);
  const [stage, setStage] = useState({ width: 440, height: 400 });
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const cards = useRef<(HTMLButtonElement | null)[]>([]);
  const closeButton = useRef<HTMLButtonElement>(null);
  const pinned = useRef(false);
  const suppressHover = useRef(false);
  const visible = items.slice(0, maxVisible);
  const n = visible.length;
  const k = Math.max(.55, Math.min(1, stage.width / 460));

  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setStage({ width: node.clientWidth, height: node.clientHeight }));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => { if (preview !== null) closeButton.current?.focus(); }, [preview]);

  const setOpen = (next: boolean) => {
    if (next === isOpen) return;
    if (open === undefined) setInner(next);
    onOpenChange?.(next);
    if (!next) { pinned.current = false; }
  };

  const showPreview = (i: number | null) => {
    if (i === null && preview !== null) {
      setReturning(preview);
      const back = preview;
      requestAnimationFrame(() => cards.current[back]?.focus());
    }
    setPreview(i);
    onPreview?.(i === null ? null : visible[i]);
  };

  const onEnter = (event: ReactPointerEvent) => {
    if (!openOnHover || event.pointerType !== "mouse" || suppressHover.current) return;
    setOpen(true);
  };
  const onLeave = (event: ReactPointerEvent) => {
    if (event.pointerType !== "mouse") return;
    suppressHover.current = false;
    if (openOnHover && !pinned.current && preview === null) setOpen(false);
  };

  const toggle = () => {
    if (isOpen && pinned.current) { setOpen(false); suppressHover.current = true; return; }
    if (isOpen) { pinned.current = true; return; }
    pinned.current = true;
    setOpen(true);
  };

  const onKeyDown = (event: ReactKeyboardEvent) => {
    if (event.key === "Escape") {
      if (preview !== null) { event.preventDefault(); showPreview(null); return; }
      if (isOpen) { event.preventDefault(); setOpen(false); trigger.current?.focus(); }
      return;
    }
    const index = cards.current.findIndex(card => card === document.activeElement);
    if (index < 0 || preview !== null) return;
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    cards.current[(index + step + n) % n]?.focus();
  };

  const mouthY = stage.height - LABEL_H - FRONT_H;
  const previewScale = Math.min(1, (stage.height - 96) / CARD_H, (stage.width - 40) / CARD_W);
  const previewPose: Pose = { x: 0, y: stage.height / 2 - 14 - mouthY, rotate: 0, scale: previewScale };

  const fanOut: Transition = reduced ? { duration: 0 } : { ...spring.smooth, visualDuration: duration.considered };
  const tuckIn: Transition = reduced ? { duration: 0 } : { ...motionTokens.spring.smooth };
  const current = preview === null ? null : visible[preview];

  return <div
    ref={root}
    className={[styles.root, className].filter(Boolean).join(" ")}
    style={style}
    data-open={isOpen ? "" : undefined}
    data-preview={preview === null ? undefined : ""}
    onPointerLeave={onLeave}
    onKeyDown={onKeyDown}
  >
    <div className={styles.anchor} style={{ top: mouthY }}>
      <motion.div
        className={styles.back}
        aria-hidden="true"
        initial={false}
        animate={{ scaleY: isOpen ? 1.04 : 1 }}
        transition={reduced ? { duration: 0 } : spring.snappy}
      />

      <ul id={listId} className={styles.files} aria-label={`${label} files`} inert={!isOpen}>
        {visible.map((item, i) => {
          const selected = preview === i;
          // While one file is previewed, the rest settle back into the folder, then fan out again when it returns.
          const pose = selected ? previewPose : isOpen && preview === null ? openPose(i, n, k) : closedPose(i, n);
          // Only the previewed file rises above the scrim. A returning file takes its own place in the hand at once, so it slides
          // straight back into the fan instead of hovering over the other files until its spring settles.
          return <li key={item.id} className={styles.file} style={{ zIndex: selected ? 61 : 1 + i }}>
            <motion.button
              ref={node => { cards.current[i] = node; }}
              type="button"
              className={styles.card}
              aria-label={`Preview ${item.title ?? item.alt}`}
              initial={false}
              animate={pose}
              transition={selected || returning === i ? (reduced ? { duration: 0 } : spring.morph) : (isOpen && preview === null ? fanOut : tuckIn)}
              onAnimationComplete={() => { if (returning === i) setReturning(null); }}
              onClick={() => showPreview(selected ? null : i)}
              tabIndex={preview === null ? 0 : -1}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- registry components stay framework agnostic */}
              <img className={styles.image} src={item.src} alt="" draggable={false} decoding="async" />
            </motion.button>
          </li>;
        })}
      </ul>

      <motion.div
        className={styles.front}
        aria-hidden="true"
        initial={false}
        style={{ transformPerspective: 520 }}
        animate={{ rotateX: isOpen ? -34 : 0 }}
        transition={reduced ? { duration: 0 } : isOpen ? { ...motionTokens.spring.smooth } : spring.smooth}
      />
    </div>

    <button
      ref={trigger}
      type="button"
      className={styles.trigger}
      style={{ top: mouthY - 18, height: FRONT_H + 18 }}
      aria-expanded={isOpen}
      aria-controls={listId}
      aria-label={`${label}, ${items.length} files`}
      onPointerEnter={onEnter}
      onClick={toggle}
    />
    <p className={styles.label} aria-hidden="true">
      <span className={styles.name}>{label}</span>
      <span className={styles.count}>{items.length} files</span>
    </p>

    <AnimatePresence>
      {current && <motion.div
        key="scrim"
        className={styles.scrim}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.instant, ease: ease.exit } }}
        transition={{ duration: reduced ? 0 : duration.standard, ease: ease.standard }}
        onClick={() => showPreview(null)}
      />}
      {current && <motion.div
        key="preview"
        className={styles.preview}
        role="dialog"
        aria-labelledby={titleId}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: reduced ? 0 : duration.standard, ease: ease.standard } }}
        exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.instant, ease: ease.exit } }}
      >
        <p id={titleId} className={styles.previewTitle} style={{ top: stage.height / 2 - 14 + CARD_H * previewScale / 2 + 14 }}>{current.title ?? current.alt}</p>
        <Button variant="secondary" size="sm" ref={closeButton} type="button" className={styles.close} aria-label="Close preview" onClick={() => showPreview(null)}>
          <Icon icon={Cancel01Icon} />
        </Button>
      </motion.div>}
    </AnimatePresence>
  </div>;
}

export default FolderStack;
