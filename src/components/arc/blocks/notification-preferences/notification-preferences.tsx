"use client";

import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
import { AnimatePresence, animate as animateElement, motion, useAnimate, useReducedMotion, type Transition } from "motion/react";
import { Bell, BellOff, Check, Inbox, Lock, Mail, RotateCcw, Smartphone, Webhook, X } from "lucide-react";
import { Avatar } from "../../avatar/avatar";
import { Button } from "../../button/button";
import { Drawer, DrawerContent } from "../../drawer/drawer";
import { Select } from "../../select/select";
import { motionTokens } from "../../lib/motion-tokens";
import {
  categories as sampleCategories,
  channels as sampleChannels,
  defaultMuted,
  defaultOverrides,
  defaultRouting,
  projects as sampleProjects,
  recipient as sampleRecipient,
  type Channel,
  type ChannelId,
  type EventCategory,
  type NotificationEvent,
  type Overrides,
  type Project,
  type Routing,
} from "./notification-preferences-data";
import styles from "./notification-preferences.module.css";

export type { Channel, ChannelId, EventCategory, NotificationEvent, Overrides, Project, Routing } from "./notification-preferences-data";

/** Everything the block saves: default routing, muted events, and per-project overrides that differ from the default. */
export interface NotificationPreferencesState {
  routing: Routing;
  muted: string[];
  overrides: Overrides;
}

export interface NotificationPreferencesProps {
  title?: string;
  description?: string;
  categories?: EventCategory[];
  channels?: Channel[];
  /** Workspace default: which channel each event goes to. */
  routing?: Routing;
  /** Event ids that send nothing at all. */
  muted?: string[];
  projects?: Project[];
  /** Per-project cells that differ from the default. */
  overrides?: Overrides;
  /** Who the preview is addressed to. */
  recipient?: { name: string; email: string; workspace: string };
  /** Event shown in the preview on first render. */
  defaultEvent?: string;
  /** Called after every change settles. Return a promise to drive the saving state; a rejection shows a retry. Without it, saving is simulated. */
  onChange?: (state: NotificationPreferencesState) => void | Promise<void>;
  /** Dentro de otra página que ya pone el título: el título queda solo para lectores de pantalla. */
  embedded?: boolean;
  className?: string;
}

type Snapshot = NotificationPreferencesState;
type HistoryEntry = { snapshot: Snapshot; label: string; keys: string[] };
type Phase = "idle" | "saving" | "saved" | "error";
type ToastState = { id: number; text: string; undoable: boolean };
type Wave = { tick: number; delays: Record<string, number> };
type NavProps = { "data-nav": ""; "data-key": string; "data-r": number; "data-c": number; tabIndex: number; onKeyDown: (event: KeyboardEvent<HTMLElement>) => void };

const { spring, duration, ease, stagger, blur } = motionTokens;
/** State marks land without overshoot: the snappy timing with its bounce removed. */
const settle: Transition = { ...spring.snappy, bounce: 0 };
const enterEase = [...ease.enter] as [number, number, number, number];
const standardEase = [...ease.standard] as [number, number, number, number];
const SAVE_DEBOUNCE = 380;
const TOAST_MS = 5000;
/** Every status label is laid out in the same cell, so the status keeps the width of the longest and never jumps. */
const STATUS_TEXT = ["Cambios guardados", "Guardando cambios", "No se pudo guardar"] as const;
const checkPath = "M4.25 9.25 L7.25 12.25 L13.75 5.75";
const dashPath = "M4.75 9 L9 9 L13.25 9";

const cellKey = (event: string, channel: ChannelId) => `${event}:${channel}`;
const overrideKey = (project: string, event: string, channel: ChannelId) => `${project}:${event}:${channel}`;
const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const listJoin = (items: string[]) => items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} y ${items.at(-1)}`;

function ChannelIcon({ id, size = 16 }: { id: ChannelId; size?: number }) {
  const Icon = id === "email" ? Mail : id === "push" ? Smartphone : id === "webhook" ? Webhook : Inbox;
  return <Icon size={size} strokeWidth={1.75} aria-hidden="true" />;
}

/** A tick that rises beside a cell once its change is saved, holds, then fades. It replays whenever `tick` grows. */
function SavedTick({ tick, reduce }: { tick: number; reduce: boolean }) {
  const [scope, animate] = useAnimate<HTMLSpanElement>();
  useEffect(() => {
    if (!tick || !scope.current) return;
    // motion: rise, hold, fade is one confirmation timeline; the 1.6s is mostly hold time.
    animate(scope.current, reduce ? { opacity: [0, 1, 1, 0] } : { opacity: [0, 1, 1, 0], scale: [.7, 1, 1, 1] }, { duration: 1.6, times: [0, .14, .72, 1], ease: "easeOut" });
  }, [tick, reduce, animate, scope]);
  return <span ref={scope} className={styles.tick} style={{ opacity: 0 }} aria-hidden="true"><Check size={9} strokeWidth={3} /></span>;
}

/** The square mark shared by cells and column headers: the fill springs in, the check draws, and a dash stands for mixed. */
function Mark({ state, delay = 0, reduce, small }: { state: boolean | "mixed"; delay?: number; reduce: boolean; small?: boolean }) {
  const on = state !== false;
  const transition: Transition = reduce ? { duration: 0 } : { ...settle, delay };
  return <span className={`${styles.mark} ${small ? styles.markSmall : ""}`} data-on={on || undefined} style={delay && !reduce ? { transitionDelay: `${delay}s` } : undefined} aria-hidden="true">
    <motion.span className={styles.markFill} initial={false} animate={{ opacity: on ? 1 : 0, scale: on ? 1 : .6 }} transition={transition} />
    <svg className={styles.markGlyph} viewBox="0 0 18 18" fill="none" focusable="false">
      <motion.path initial={false} animate={{ d: state === "mixed" ? dashPath : checkPath, pathLength: on ? 1 : 0, opacity: on ? 1 : 0 }} transition={reduce ? { duration: 0 } : { d: settle, pathLength: { ...settle, delay }, opacity: { duration: duration.instant, delay } }} stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  </span>;
}

interface CellProps {
  label: string;
  checked: boolean;
  lockedReason?: string;
  inactive?: boolean;
  differs?: boolean;
  delay: number;
  ripple: number;
  saved: number;
  reduce: boolean;
  nav: NavProps;
  onToggle: () => void;
}

/** One routing cell. A column toggle hands it a delay, so fills land one row after another and a soft ring spreads from each. */
function Cell({ label, checked, lockedReason, inactive, differs, delay, ripple, saved, reduce, nav, onToggle }: CellProps) {
  const [scope, animate] = useAnimate<HTMLSpanElement>();
  useEffect(() => {
    if (!ripple || reduce || !scope.current) return;
    animate(scope.current, { scale: [.55, 2.1], opacity: [.32, 0] }, { duration: duration.considered, ease: enterEase, delay });
  }, [ripple, reduce, delay, animate, scope]);
  const state = lockedReason ? "Siempre activo" : checked ? "Activo" : "Inactivo";
  return <div role="gridcell" className={styles.cellWrap}>
    <button type="button" role="checkbox" aria-checked={checked} aria-disabled={lockedReason || inactive ? true : undefined}
      aria-label={`${label}, ${state}${lockedReason ? `. ${lockedReason}` : ""}${differs ? ", distinto de tu ajuste general" : ""}`}
      className={styles.cell} data-differs={differs || undefined} data-locked={lockedReason ? "" : undefined} onClick={onToggle} {...nav}>
      <span className={styles.cellTile} aria-hidden="true" />
      <span ref={scope} className={styles.ripple} style={{ opacity: 0 }} aria-hidden="true" />
      {lockedReason ? <span className={styles.lock} aria-hidden="true"><Lock size={13} strokeWidth={1.75} /></span> : <Mark state={checked} delay={delay} reduce={reduce} />}
      {differs && <span className={styles.diffDot} aria-hidden="true" />}
      <SavedTick tick={saved} reduce={reduce} />
    </button>
  </div>;
}

/** Arrow keys walk a grid of [data-nav] elements by their row and column, like a spreadsheet. */
function onGridKey(event: KeyboardEvent<HTMLElement>) {
  if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key) || event.altKey || event.metaKey) return;
  const root = event.currentTarget.closest("[data-navroot]");
  if (!root) return;
  const items = Array.from(root.querySelectorAll<HTMLElement>("[data-nav]")).map(element => ({ element, r: Number(element.dataset.r), c: Number(element.dataset.c) }));
  const r = Number(event.currentTarget.dataset.r), c = Number(event.currentTarget.dataset.c);
  const inRow = (row: number) => items.filter(item => item.r === row).sort((a, b) => a.c - b.c);
  let next: (typeof items)[number] | undefined;
  if (event.key === "ArrowLeft") next = inRow(r).filter(item => item.c < c).at(-1);
  else if (event.key === "ArrowRight") next = inRow(r).find(item => item.c > c);
  else if (event.key === "Home") next = event.ctrlKey ? items[0] : inRow(r)[0];
  else if (event.key === "End") next = event.ctrlKey ? items.at(-1) : inRow(r).at(-1);
  else {
    const rows = [...new Set(items.map(item => item.r))].sort((a, b) => a - b);
    const row = event.key === "ArrowUp" ? rows.filter(value => value < r).at(-1) : rows.find(value => value > r);
    if (row !== undefined) next = inRow(row).sort((a, b) => Math.abs(a.c - c) - Math.abs(b.c - c))[0];
  }
  if (!next) return;
  event.preventDefault();
  next.element.focus();
}

export function NotificationPreferences({
  title = "Notificaciones",
  description = "Elige por dónde te llega cada evento. Los cambios se guardan solos.",
  categories = sampleCategories,
  channels = sampleChannels,
  routing: initialRouting = defaultRouting,
  muted: initialMuted = defaultMuted,
  projects = sampleProjects,
  overrides: initialOverrides = defaultOverrides,
  recipient = sampleRecipient,
  defaultEvent,
  onChange,
  embedded,
  className,
}: NotificationPreferencesProps) {
  const uid = useId();
  const reduce = !!useReducedMotion();
  const events = useMemo(() => categories.flatMap(category => category.events), [categories]);
  const eventById = useMemo(() => new Map(events.map(event => [event.id, event])), [events]);

  const [state, setState] = useState<Snapshot>(() => ({ routing: initialRouting, muted: initialMuted, overrides: initialOverrides }));
  const { routing, muted, overrides } = state;
  const [selected, setSelected] = useState(defaultEvent ?? events[0]?.id ?? "");
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [wave, setWave] = useState<Wave>({ tick: 0, delays: {} });
  const [saved, setSaved] = useState<Record<string, number>>({});
  const [phase, setPhase] = useState<Phase>("idle");
  const [toast, setToast] = useState<ToastState | null>(null);
  const [announce, setAnnounce] = useState("");
  const [cursor, setCursor] = useState(`label:${events[0]?.id}`);
  const [drawerCursor, setDrawerCursor] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [project, setProject] = useState(projects[0]?.id ?? "");
  const [card, setCard] = useState<HTMLDivElement | null>(null);
  const [narrow, setNarrow] = useState(false);

  const latest = useRef(state);
  const pending = useRef(new Set<string>());
  const timers = useRef<{ save?: number; toast?: number }>({});
  const toastHeld = useRef(false);
  const alive = useRef(true);
  const onChangeRef = useRef(onChange);
  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);

  useEffect(() => {
    alive.current = true;
    const current = timers.current;
    return () => { alive.current = false; window.clearTimeout(current.save); window.clearTimeout(current.toast); };
  }, []);

  // On a wide card the drawer slides in over the card. On a narrow one the card is taller than the screen, so it rises as a page-level sheet where the trigger is.
  useEffect(() => {
    if (!card || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setNarrow(entry.contentRect.width < 640));
    observer.observe(card);
    return () => observer.disconnect();
  }, [card]);

  const isMuted = useCallback((event: string) => muted.includes(event), [muted]);
  const effective = (snapshot: Snapshot, projectId: string, event: string, channel: ChannelId) => snapshot.overrides[projectId]?.[event]?.[channel] ?? snapshot.routing[event]?.[channel] ?? false;
  const differences = (snapshot: Snapshot, projectId: string) => events.flatMap(event => channels.flatMap(channel => {
    const value = snapshot.overrides[projectId]?.[event.id]?.[channel.id];
    return value !== undefined && value !== snapshot.routing[event.id]?.[channel.id] && !event.locked?.[channel.id] ? [{ event, channel, value }] : [];
  }));

  /* Saving */
  const flush = useCallback(async () => {
    const keys = [...pending.current];
    pending.current.clear();
    try {
      const result = onChangeRef.current?.(latest.current);
      await (result ?? new Promise<void>(resolve => window.setTimeout(resolve, 420)));
      if (!alive.current) return;
      setSaved(previous => { const next = { ...previous }; for (const key of keys) next[key] = (next[key] ?? 0) + 1; return next; });
      if (pending.current.size === 0) setPhase("saved");
    } catch {
      if (!alive.current) return;
      keys.forEach(key => pending.current.add(key));
      setPhase("error");
      setAnnounce("No se pudo guardar el último cambio");
    }
  }, []);

  const queueSave = useCallback((keys: string[]) => {
    keys.forEach(key => pending.current.add(key));
    setPhase("saving");
    window.clearTimeout(timers.current.save);
    timers.current.save = window.setTimeout(() => { void flush(); }, SAVE_DEBOUNCE);
  }, [flush]);

  /* Undo toast */
  const armToast = useCallback(() => {
    window.clearTimeout(timers.current.toast);
    if (!toastHeld.current) timers.current.toast = window.setTimeout(() => setToast(null), TOAST_MS);
  }, []);
  const showToast = useCallback((text: string, undoable: boolean) => {
    setToast(previous => ({ id: (previous?.id ?? 0) + 1, text, undoable }));
    armToast();
  }, [armToast]);
  const holdToast = (held: boolean) => { toastHeld.current = held; if (held) window.clearTimeout(timers.current.toast); else armToast(); };

  function commit(next: Snapshot, label: string, keys: string[], delays: Record<string, number> = {}) {
    const previous = latest.current;
    latest.current = next;
    setState(next);
    setHistory(entries => [...entries.slice(-24), { snapshot: previous, label, keys }]);
    setWave(current => ({ tick: current.tick + 1, delays }));
    setAnnounce(label);
    queueSave(keys);
    showToast(label, true);
  }

  function undo() {
    const entry = history.at(-1);
    if (!entry) return;
    latest.current = entry.snapshot;
    setState(entry.snapshot);
    setHistory(entries => entries.slice(0, -1));
    setWave(current => ({ tick: current.tick + 1, delays: {} }));
    queueSave(entry.keys);
    setAnnounce(`Undone: ${lower(entry.label)}`);
    showToast(`Undone: ${lower(entry.label)}`, false);
  }

  /* Changes */
  function toggleCell(event: NotificationEvent, channel: Channel) {
    setSelected(event.id);
    if (event.locked?.[channel.id]) { setAnnounce(event.locked[channel.id] ?? ""); return; }
    if (isMuted(event.id)) { setAnnounce(`Reactiva «${lower(event.label)}» para cambiar por dónde llega`); return; }
    const value = !routing[event.id][channel.id];
    commit({ ...state, routing: { ...routing, [event.id]: { ...routing[event.id], [channel.id]: value } } },
      `${channel.label} ${value ? "activado" : "desactivado"} para «${lower(event.label)}»`, [cellKey(event.id, channel.id)]);
  }

  function columnState(channel: Channel): boolean | "mixed" {
    const open = events.filter(event => !event.locked?.[channel.id]);
    const count = open.filter(event => routing[event.id][channel.id]).length;
    return count === 0 ? false : count === open.length ? true : "mixed";
  }

  function toggleColumn(channel: Channel) {
    const value = columnState(channel) !== true;
    const next: Routing = { ...routing };
    const delays: Record<string, number> = {};
    const keys: string[] = [];
    let step = 0;
    categories.forEach((category, categoryIndex) => category.events.forEach(event => {
      step++;
      if (event.locked?.[channel.id] || routing[event.id][channel.id] === value) return;
      next[event.id] = { ...next[event.id], [channel.id]: value };
      const key = cellKey(event.id, channel.id);
      delays[key] = (step + categoryIndex) * stagger.item;
      keys.push(key);
    }));
    if (!keys.length) return;
    commit({ ...state, routing: next }, `${channel.label} ${value ? "activado" : "desactivado"} para ${keys.length} ${keys.length === 1 ? "evento" : "eventos"}`, keys, delays);
  }

  function toggleMute(event: NotificationEvent) {
    if (event.unmutable) { setAnnounce(event.unmutable); return; }
    const on = !isMuted(event.id);
    commit({ ...state, muted: on ? [...muted, event.id] : muted.filter(id => id !== event.id) }, `${on ? "Silenciado" : "Reactivado"} ${lower(event.label)}`, [`${event.id}:mute`]);
    setSelected(event.id);
  }

  function setOverride(projectId: string, event: NotificationEvent, channel: Channel, value: boolean | undefined, label: string) {
    const forProject = { ...(overrides[projectId] ?? {}) };
    const cells = { ...(forProject[event.id] ?? {}) };
    if (value === undefined || value === routing[event.id][channel.id]) delete cells[channel.id];
    else cells[channel.id] = value;
    if (Object.keys(cells).length) forProject[event.id] = cells; else delete forProject[event.id];
    commit({ ...state, overrides: { ...overrides, [projectId]: forProject } }, label, [overrideKey(projectId, event.id, channel.id)]);
  }

  function toggleOverride(projectId: string, event: NotificationEvent, channel: Channel) {
    const name = projects.find(item => item.id === projectId)?.name ?? "this project";
    if (event.locked?.[channel.id]) { setAnnounce(event.locked[channel.id] ?? ""); return; }
    if (isMuted(event.id)) { setAnnounce(`«${event.label}» está silenciado. Reactívalo primero en la tabla.`); return; }
    const value = !effective(state, projectId, event.id, channel.id);
    setOverride(projectId, event, channel, value, `${channel.label} ${value ? "activado" : "desactivado"} para «${lower(event.label)}» en ${name}`);
  }

  function resetProject(projectId: string) {
    const list = differences(state, projectId);
    const name = projects.find(item => item.id === projectId)?.name ?? "Este proyecto";
    if (!list.length) return;
    commit({ ...state, overrides: { ...overrides, [projectId]: {} } }, `${name} vuelve a tus ajustes generales`, list.map(item => overrideKey(projectId, item.event.id, item.channel.id)));
  }

  function retry() { setPhase("saving"); void flush(); }

  function openProject(projectId: string) { setProject(projectId); setDrawerOpen(true); }

  const nav = (key: string, r: number, c: number, active: string): NavProps => ({ "data-nav": "", "data-key": key, "data-r": r, "data-c": c, tabIndex: key === active ? 0 : -1, onKeyDown: onGridKey });
  const trackFocus = (setter: (key: string) => void) => (event: FocusEvent<HTMLElement>) => {
    const key = (event.target as HTMLElement).dataset?.key;
    if (key) setter(key);
  };

  const selectedEvent = eventById.get(selected) ?? events[0];
  const overrideCount = projects.filter(item => differences(state, item.id).length > 0).length;
  const statusText = STATUS_TEXT[phase === "saving" ? 1 : phase === "error" ? 2 : 0];
  const currentProject = projects.find(item => item.id === project) ?? projects[0];
  const projectDiffs = currentProject ? differences(state, currentProject.id) : [];

  // Undo from anywhere in the block, including the drawer, which portals inside it.
  function onRootKey(event: KeyboardEvent<HTMLElement>) {
    if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === "z" && history.length) {
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, [contenteditable='true']")) return;
      event.preventDefault();
      undo();
    }
  }

  const toastNode = <UndoToast toast={toast} canUndo={history.length > 0} reduce={reduce} onUndo={undo} onDismiss={() => setToast(null)} onHold={holdToast} inDrawer={drawerOpen} />;

  let row = 0;
  return (
    <section className={[styles.root, className].filter(Boolean).join(" ")} aria-labelledby={`${uid}-title`} onKeyDown={onRootKey}>
      <div ref={setCard} className={styles.card}>
        <header className={styles.header}>
          <div className={styles.heading}>
            <h2 id={`${uid}-title`} className={embedded ? styles.srOnly : undefined}>{title}</h2>
            {description && !embedded ? <p>{description}</p> : null}
          </div>
          <div className={styles.headerActions}>
            <span className={styles.status} data-phase={phase}>
              <span className={styles.statusDot} aria-hidden="true" />
              <span className={styles.statusText}>
                {STATUS_TEXT.map(text => <span key={text} className={styles.statusSizer} aria-hidden="true">{text}</span>)}
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span key={statusText} className={styles.statusLine} initial={reduce ? { opacity: 0 } : { opacity: 0, y: "0.4em", filter: `blur(${blur.subtle}px)` }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                    exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: "-0.4em", filter: `blur(${blur.subtle}px)`, transition: { duration: duration.exit, ease: standardEase } }}
                    transition={{ duration: reduce ? 0 : duration.standard, ease: enterEase }}>{statusText}</motion.span>
                </AnimatePresence>
              </span>
            </span>
            {phase === "error" && <Button size="sm" variant="secondary" onClick={retry}>Reintentar</Button>}
            {projects.length > 0 && <Button size="sm" variant="secondary" onClick={() => setDrawerOpen(true)} aria-haspopup="dialog">
              Excepciones por proyecto{overrideCount ? <span className={styles.count}>{overrideCount}</span> : null}
            </Button>}
          </div>
        </header>

        <div className={styles.layout}>
          <div role="grid" aria-labelledby={`${uid}-title`} aria-describedby={`${uid}-hint`} className={styles.matrix} data-navroot="" onFocus={trackFocus(setCursor)}>
            <p id={`${uid}-hint`} className={styles.srOnly}>Las flechas se mueven entre celdas. Espacio activa o desactiva un canal. Los cambios se guardan solos.</p>
            <div role="row" className={`${styles.row} ${styles.headRow}`}>
              <div role="columnheader" className={styles.corner}>Evento</div>
              {channels.map((channel, index) => {
                const colState = columnState(channel);
                return <div role="columnheader" key={channel.id} className={styles.colHead}>
                  <button type="button" role="checkbox" aria-checked={colState === "mixed" ? "mixed" : colState} aria-label={`${channel.label} para todos los eventos`}
                    className={styles.colButton} onClick={() => toggleColumn(channel)} {...nav(`head:${channel.id}`, 0, index + 1, cursor)}>
                    <span className={styles.colIcon}><ChannelIcon id={channel.id} /></span>
                    <span className={styles.colLabel}><Mark state={colState} reduce={reduce} small /><span>{channel.short}</span></span>
                  </button>
                </div>;
              })}
              <div role="columnheader" className={styles.muteHead}><span className={styles.srOnly}>Silenciar</span></div>
            </div>

            {categories.map(category => <div role="rowgroup" key={category.id} aria-label={category.label} className={styles.group}>
              <div className={styles.groupLabel} aria-hidden="true">{category.label}</div>
              {category.events.map(event => {
                const r = ++row;
                const isSelected = event.id === selectedEvent?.id;
                const eventMuted = isMuted(event.id);
                return <div role="row" key={event.id} className={styles.row} data-selected={isSelected || undefined} data-muted={eventMuted || undefined}>
                  <div role="rowheader" className={styles.labelCell}>
                    {isSelected && <motion.span layoutId={`${uid}-selected`} className={styles.selectedBar} transition={reduce ? { duration: 0 } : spring.morph} aria-hidden="true" />}
                    <button type="button" className={styles.labelButton} aria-current={isSelected || undefined} onClick={() => setSelected(event.id)} aria-label={`${event.label}${eventMuted ? ", silenciado" : ""}. Ver vista previa`} {...nav(`label:${event.id}`, r, 0, cursor)}>
                      <span className={styles.eventName}>{event.label}</span>
                      <AnimatePresence initial={false}>
                        {eventMuted && <motion.span key="muted" className={styles.mutedTag} initial={{ opacity: 0, x: reduce ? 0 : -4 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, transition: { duration: duration.exit, ease: [...ease.exit] } }} transition={reduce ? { duration: 0 } : settle}>Silenciado</motion.span>}
                      </AnimatePresence>
                    </button>
                  </div>
                  {channels.map((channel, index) => {
                    const key = cellKey(event.id, channel.id);
                    return <Cell key={channel.id} label={`${channel.label} para «${lower(event.label)}»`} checked={event.locked?.[channel.id] ? true : routing[event.id][channel.id]} lockedReason={event.locked?.[channel.id]}
                      inactive={eventMuted} delay={wave.delays[key] ?? 0} ripple={key in wave.delays ? wave.tick : 0} saved={saved[key] ?? 0} reduce={reduce}
                      nav={nav(`cell:${key}`, r, index + 1, cursor)} onToggle={() => toggleCell(event, channel)} />;
                  })}
                  <div role="gridcell" className={styles.muteCell}>
                    {event.unmutable
                      ? <span className={styles.muteLocked} title={event.unmutable}><Lock size={13} strokeWidth={1.75} aria-hidden="true" /><span className={styles.srOnly}>{event.unmutable}</span></span>
                      : <button type="button" className={styles.muteButton} aria-pressed={eventMuted} aria-label={`Silenciar «${lower(event.label)}»`} onClick={() => toggleMute(event)} {...nav(`mute:${event.id}`, r, channels.length + 1, cursor)}>
                        <span className={styles.muteIcon} aria-hidden="true">
                          <AnimatePresence initial={false} mode="popLayout">
                            <motion.span key={eventMuted ? "off" : "on"} className={styles.muteGlyph} initial={reduce ? { opacity: 0 } : { opacity: 0, scale: .6, filter: `blur(${blur.subtle}px)` }} animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }} exit={{ opacity: 0, scale: reduce ? 1 : .6, transition: { duration: duration.exit, ease: [...ease.exit] } }} transition={reduce ? { duration: 0 } : settle}>
                              {eventMuted ? <BellOff size={16} strokeWidth={1.75} /> : <Bell size={16} strokeWidth={1.75} />}
                            </motion.span>
                          </AnimatePresence>
                        </span>
                        <SavedTick tick={saved[`${event.id}:mute`] ?? 0} reduce={reduce} />
                      </button>}
                  </div>
                </div>;
              })}
            </div>)}
          </div>

          <Preview uid={uid} event={selectedEvent} channels={channels} routing={routing} muted={selectedEvent ? isMuted(selectedEvent.id) : false} recipient={recipient} reduce={reduce}
            projectsDiffering={selectedEvent ? projects.filter(item => channels.some(channel => { const value = overrides[item.id]?.[selectedEvent.id]?.[channel.id]; return value !== undefined && value !== routing[selectedEvent.id]?.[channel.id]; })) : []}
            onUnmute={() => selectedEvent && toggleMute(selectedEvent)} onOpenProject={openProject} />
        </div>

        {!drawerOpen && toastNode}

        {currentProject && <Drawer open={drawerOpen} onOpenChange={setDrawerOpen}>
          <DrawerContent container={narrow ? undefined : card} side={narrow ? "bottom" : "right"} title="Excepciones por proyecto" description="Celdas distintas de tu ajuste general en un proyecto." className={styles.drawer}>
            {currentProject && <div className={styles.drawerBody}>
              <Select label="Proyecto" value={currentProject.id} onValueChange={setProject}
                options={projects.map(item => { const count = differences(state, item.id).length; return { value: item.id, label: count ? `${item.name} (${count} ${count === 1 ? "cambio" : "cambios"})` : item.name }; })} />

              <div role="grid" aria-label={`Canales en ${currentProject.name}`} className={styles.mini} data-navroot="" onFocus={trackFocus(setDrawerCursor)}>
                <div role="row" className={`${styles.miniRow} ${styles.miniHead}`}>
                  <div role="columnheader" className={styles.miniCorner}>Evento</div>
                  {channels.map(channel => <div role="columnheader" key={channel.id} className={styles.miniColHead} title={channel.label}>
                    <ChannelIcon id={channel.id} size={15} /><span className={styles.srOnly}>{channel.label}</span>
                  </div>)}
                </div>
                {events.map((event, eventIndex) => {
                  const eventMuted = isMuted(event.id);
                  const firstKey = `o:${overrideKey(currentProject.id, events[0].id, channels[0].id)}`;
                  return <div role="row" key={event.id} className={styles.miniRow} data-muted={eventMuted || undefined}>
                    <div role="rowheader" className={styles.miniLabel}>
                      <span>{event.label}</span>
                      {eventMuted && <span className={styles.mutedTag}>Silenciado</span>}
                    </div>
                    {channels.map((channel, index) => {
                      const key = overrideKey(currentProject.id, event.id, channel.id);
                      const value = event.locked?.[channel.id] ? true : effective(state, currentProject.id, event.id, channel.id);
                      const differs = !event.locked?.[channel.id] && value !== routing[event.id][channel.id];
                      return <Cell key={channel.id} label={`${channel.label} para «${lower(event.label)}» en ${currentProject.name}`} checked={value} lockedReason={event.locked?.[channel.id]} inactive={eventMuted} differs={differs}
                        delay={0} ripple={0} saved={saved[key] ?? 0} reduce={reduce}
                        nav={nav(`o:${key}`, eventIndex, index, drawerCursor.startsWith(`o:${currentProject.id}:`) ? drawerCursor : firstKey)} onToggle={() => toggleOverride(currentProject.id, event, channel)} />;
                    })}
                  </div>;
                })}
              </div>

              <section className={styles.diffs} aria-labelledby={`${uid}-diffs`}>
                <div className={styles.diffsHead}>
                  <h3 id={`${uid}-diffs`}>Distinto de tu ajuste general</h3>
                  <span className={styles.diffCount}>{projectDiffs.length}</span>
                </div>
                <ul className={styles.diffList}>
                  <AnimatePresence initial={false}>
                    {projectDiffs.map(({ event, channel, value }) => <motion.li key={`${event.id}:${channel.id}`} className={styles.diffItem}
                      initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0, transition: { duration: duration.exit, ease: [...ease.exit] } }} transition={reduce ? { duration: 0 } : spring.smooth}>
                      <div className={styles.diffInner}>
                        <span className={styles.diffIcon}><ChannelIcon id={channel.id} size={15} /></span>
                        <span className={styles.diffCopy}>
                          <span className={styles.diffName}>{event.label}, {channel.label}</span>
                          <span className={styles.diffNote}>{value ? "On" : "Off"} here, {value ? "off" : "on"} by default</span>
                        </span>
                        <button type="button" className={styles.resetButton} onClick={() => setOverride(currentProject.id, event, channel, undefined, `Restablecer ${channel.label} para «${lower(event.label)}» en ${currentProject.name}`)}
                          aria-label={`Restablecer ${channel.label} para «${lower(event.label)}» a tu ajuste general`}>
                          <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" /><span>Restablecer</span>
                        </button>
                      </div>
                    </motion.li>)}
                  </AnimatePresence>
                </ul>
                <AnimatePresence initial={false} mode="popLayout">
                  {projectDiffs.length === 0
                    ? <motion.p key="same" className={styles.diffEmpty} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: duration.exit } }} transition={{ duration: reduce ? 0 : duration.standard, ease: enterEase }}>{currentProject.name} follows your defaults everywhere.</motion.p>
                    : <motion.div key="reset" className={styles.diffFooter} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: duration.exit } }} transition={{ duration: reduce ? 0 : duration.standard, ease: enterEase }}>
                      <Button size="sm" variant="ghost" onClick={() => resetProject(currentProject.id)}>Reset all for {currentProject.name}</Button>
                    </motion.div>}
                </AnimatePresence>
              </section>
              {drawerOpen && toastNode}
            </div>}
          </DrawerContent>
        </Drawer>}

        <p className={styles.srOnly} role="status" aria-live="polite">{announce}</p>
      </div>
    </section>
  );
}

/* Undo toast: the only floating layer in the block. It sits over the card, or inside the drawer while that is open, so it stays reachable. */
function UndoToast({ toast, canUndo, reduce, onUndo, onDismiss, onHold, inDrawer }: { toast: ToastState | null; canUndo: boolean; reduce: boolean; onUndo: () => void; onDismiss: () => void; onHold: (held: boolean) => void; inDrawer: boolean }) {
  return <div className={inDrawer ? styles.toastDock : styles.toastLayer}>
    <AnimatePresence initial={false}>
      {toast && <motion.div key="toast" className={styles.toast} role="status" aria-live="polite"
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduce ? { opacity: 0, transition: { duration: duration.instant } } : { opacity: 0, y: 8, scale: .98, transition: { duration: duration.exit, ease: [...ease.exit] } }}
        transition={reduce ? { duration: 0 } : spring.smooth}
        onPointerEnter={() => onHold(true)} onPointerLeave={() => onHold(false)}
        onFocus={() => onHold(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onHold(false); }}>
        <span className={styles.toastText}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={toast.id} className={styles.toastLine}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: "0.4em", filter: `blur(${blur.subtle}px)` }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: "-0.4em", filter: `blur(${blur.subtle}px)`, transition: { duration: duration.exit, ease: standardEase } }}
              transition={{ duration: reduce ? 0 : duration.standard, ease: enterEase }}>{toast.text}</motion.span>
          </AnimatePresence>
        </span>
        {toast.undoable && canUndo && <button type="button" className={styles.toastUndo} onClick={onUndo}>Deshacer</button>}
        <button type="button" className={styles.toastClose} onClick={onDismiss} aria-label="Cerrar"><X size={14} strokeWidth={1.75} aria-hidden="true" /></button>
      </motion.div>}
    </AnimatePresence>
  </div>;
}

/* Preview */

interface PreviewProps {
  uid: string;
  event: NotificationEvent | undefined;
  channels: Channel[];
  routing: Routing;
  muted: boolean;
  recipient: { name: string; email: string; workspace: string };
  reduce: boolean;
  projectsDiffering: Project[];
  onUnmute: () => void;
  onOpenProject: (id: string) => void;
}

function AppMark({ workspace, size = "md" }: { workspace: string; size?: "sm" | "md" }) {
  return <span className={`${styles.appMark} ${size === "sm" ? styles.appMarkSmall : ""}`} aria-hidden="true">{workspace.charAt(0)}</span>;
}

function ChannelPreview({ channel, event, recipient }: { channel: Channel; event: NotificationEvent; recipient: PreviewProps["recipient"] }) {
  const { preview } = event;
  const destination = channel.id === "email" ? recipient.email : channel.id === "push" ? "Teléfono" : channel.id === "webhook" ? "Webhook de alertas" : "Bandeja de alertas";
  let body: ReactNode;
  if (channel.id === "email") {
    body = <div className={`${styles.surface} ${styles.email}`}>
      <div className={styles.emailTop}><span className={styles.sender}>{recipient.workspace}</span><span className={styles.time}>09:41</span></div>
      <p className={styles.subject}>{preview.email.subject}</p>
      <p className={styles.preheader}>{preview.email.preheader}</p>
    </div>;
  } else if (channel.id === "push") {
    body = <div className={`${styles.surface} ${styles.push}`}>
      <AppMark workspace={recipient.workspace} />
      <div className={styles.pushCopy}>
        <div className={styles.pushTop}><span className={styles.pushApp}>{recipient.workspace}</span><span className={styles.time}>ahora</span></div>
        <p className={styles.pushTitle}>{preview.push?.title}</p>
        <p className={styles.pushBody}>{preview.push?.body}</p>
      </div>
    </div>;
  } else if (channel.id === "webhook") {
    body = <div className={`${styles.surface} ${styles.slack}`}>
      <AppMark workspace={recipient.workspace} />
      <div className={styles.slackCopy}>
        <div className={styles.slackTop}><span className={styles.sender}>{recipient.workspace}</span><span className={styles.appTag}>POST</span><span className={styles.time}>09:41</span></div>
        <p className={styles.slackLead}>{preview.webhook.lead}</p>
        {preview.webhook.detail && <p className={styles.slackQuote}>{preview.webhook.detail}</p>}
      </div>
    </div>;
  } else {
    body = <div className={`${styles.surface} ${styles.inApp}`}>
      {preview.actor ? <Avatar name={preview.actor.name} src={preview.actor.src} size="sm" /> : <AppMark workspace={recipient.workspace} size="sm" />}
      <div className={styles.inAppCopy}>
        <p className={styles.inAppText}>{preview.inApp.text}</p>
        <p className={styles.inAppMeta}>{preview.inApp.context} · ahora</p>
      </div>
      <span className={styles.unread} aria-label="Sin leer" role="img" />
    </div>;
  }
  return <div className={styles.channelPreview}>
    <div className={styles.caption}><ChannelIcon id={channel.id} size={14} /><span className={styles.captionName}>{channel.label}</span><span className={styles.captionTo}>{destination}</span></div>
    {body}
  </div>;
}

function Preview({ uid, event, channels, routing, muted, recipient, reduce, projectsDiffering, onUnmute, onOpenProject }: PreviewProps) {
  const stackFrame = useRef<HTMLDivElement>(null);
  const stackInner = useRef<HTMLDivElement>(null);
  const stackHeight = useRef(0);
  const morph = useRef<{ stop: () => void } | null>(null);
  // Follow the content's own height between switches; channels opening and closing already animate it.
  useEffect(() => {
    const inner = stackInner.current;
    if (!inner || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => { stackHeight.current = inner.offsetHeight; });
    observer.observe(inner);
    stackHeight.current = inner.offsetHeight;
    return () => observer.disconnect();
  }, []);
  // A new event swaps the whole stack at once, so the frame eases from the old height to the new one instead of snapping.
  const eventId = event?.id;
  useLayoutEffect(() => {
    const frame = stackFrame.current, inner = stackInner.current;
    if (!frame || !inner) return;
    const from = morph.current ? frame.offsetHeight : stackHeight.current;
    const to = inner.offsetHeight;
    morph.current?.stop();
    morph.current = null;
    stackHeight.current = to;
    if (reduce || !from || Math.abs(from - to) < 1) { frame.style.height = ""; return; }
    frame.style.height = `${from}px`;
    const controls = animateElement(frame, { height: [from, to] }, spring.smooth);
    morph.current = controls;
    controls.then(() => { if (morph.current === controls) { morph.current = null; frame.style.height = ""; } });
  }, [eventId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!event) return null;
  const enabled = channels.filter(channel => event.locked?.[channel.id] || routing[event.id]?.[channel.id]);
  const off = channels.filter(channel => !enabled.includes(channel));
  const visible = muted ? [] : enabled;
  const summary = muted ? "Silenciado, no se envía nada" : visible.length === 0 ? "No se envía a ningún sitio" : `Sale por ${visible.length} de ${channels.length} canales`;
  const collapse = {
    initial: { height: 0, opacity: 0 },
    animate: { height: "auto", opacity: 1 },
    exit: { height: 0, opacity: 0, transition: reduce ? { duration: 0 } : { height: spring.smooth, opacity: { duration: duration.exit, ease: [...ease.exit] } } },
    transition: reduce ? { duration: 0 } : { height: spring.smooth, opacity: { duration: duration.standard, ease: enterEase, delay: .06 } },
  } as const;
  return <aside className={styles.preview} aria-labelledby={`${uid}-preview`}>
    <div className={styles.previewHead}>
      <h3 id={`${uid}-preview`} className={styles.previewTitle}>Vista previa</h3>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.p key={event.id} className={styles.previewEvent} initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: duration.exit } }} transition={reduce ? { duration: 0 } : { duration: duration.standard, ease: enterEase }}>
          {event.label}<span className={styles.previewSummary}> · {summary}</span>
        </motion.p>
      </AnimatePresence>
    </div>

    <div ref={stackFrame} className={styles.stackFrame}>
    <div ref={stackInner}>
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.div key={event.id} className={styles.previewStack}
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10, filter: `blur(${blur.subtle}px)` }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
        exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -6, transition: { duration: duration.exit, ease: [...ease.exit] } }}
        transition={reduce ? { duration: 0 } : { duration: duration.standard, ease: enterEase }}>
        <AnimatePresence initial={false}>
          {visible.map(channel => <motion.div key={channel.id} className={styles.previewItem} {...collapse}>
            <div className={styles.previewPad}><ChannelPreview channel={channel} event={event} recipient={recipient} /></div>
          </motion.div>)}
        </AnimatePresence>
        {/* The empty state grows on the same spring the last channel collapses on, so the stack trades one for the other without a jump. */}
        <AnimatePresence initial={false}>
          {visible.length === 0 && <motion.div key={muted ? "muted" : "none"} className={styles.previewItem} {...collapse}>
            <div className={styles.previewEmpty}>
              <BellOff size={20} strokeWidth={1.75} aria-hidden="true" />
              <p className={styles.emptyTitle}>{muted ? "Este evento está silenciado" : "Este evento no se envía a ningún sitio"}</p>
              <p className={styles.emptyBody}>{muted ? "No te llega nada, ni siquiera dentro de Matrix." : "Activa un canal en su fila para enterarte."}</p>
              {muted && <Button size="sm" variant="secondary" onClick={onUnmute}>Reactivar «{lower(event.label)}»</Button>}
            </div>
          </motion.div>}
        </AnimatePresence>
        <AnimatePresence initial={false}>
          {!muted && off.length > 0 && visible.length > 0 && <motion.div key="not-sent" className={styles.previewItem} {...collapse}>
            <p className={styles.notSent}>No sale por {listJoin(off.map(channel => channel.label))}</p>
          </motion.div>}
        </AnimatePresence>
        {projectsDiffering.length > 0 && <div className={styles.overrideNote}>
          <span>Distinto en</span>
          {projectsDiffering.map((item, index) => <Fragment key={item.id}>
            <button type="button" className={styles.linkButton} onClick={() => onOpenProject(item.id)}>{item.name}</button>{index < projectsDiffering.length - 1 ? <span>,</span> : null}
          </Fragment>)}
        </div>}
      </motion.div>
    </AnimatePresence>
    </div>
    </div>
  </aside>;
}

export default NotificationPreferences;
