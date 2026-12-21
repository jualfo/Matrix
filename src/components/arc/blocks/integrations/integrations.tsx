"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode, Ref } from "react";
import { AnimatePresence, LayoutGroup, animate, motion, useIsPresent, useMotionValue, useReducedMotion } from "motion/react";
import type { AnimationPlaybackControls, HTMLMotionProps, TargetAndTransition, Transition, Variants } from "motion/react";
import { ArrowUpRight, Eye, PenLine, Plus, RefreshCw, Unplug } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "../../button/button";
import { Drawer, DrawerContent } from "../../drawer/drawer";
import { HoldToConfirm } from "../../hold-to-confirm/hold-to-confirm";
import { SearchField } from "../../search-field/search-field";
import { motionTokens } from "../../lib/motion-tokens";
import styles from "./integrations.module.css";

type Category = string;
type Filter = string;
type Status = "idle" | "connecting" | "connected";
type Access = { kind: "read" | "write" | "sync"; text: string };
/** Official brand marks (Simple Icons, CC0) in each brand's color; multicolor marks such as Slack and Google Drive carry their full palette as layers. Marks are sample content, not endorsements. */
/**
 * Integraciones de Matrix (adaptado del bloque Pro «Integrations» de Arc). Cada tarjeta muestra si la conexión está activa; «Conectar»
 * lleva al OAuth o a la página donde se configura, y desconectar (cuando Matrix lo permite) es mantener pulsado.
 */
export type IntegrationItem = {
  id: string;
  name: string;
  category: Category;
  description: string;
  access: Access[];
  icon: ReactNode;
  connected: boolean;
  /** Qué está conectado (cuentas, servidor…). */
  detail?: string;
  /** Adónde lleva «Conectar»: un OAuth o la página con el formulario. */
  connectHref: string;
  /** Página donde se gestiona una vez conectada. */
  manageHref?: string;
  canDisconnect?: boolean;
};
export interface IntegrationsProps {
  items: IntegrationItem[];
  categories: { id: Category; label: string }[];
  onDisconnect?: (id: string) => Promise<void>;
  onNavigate?: (href: string) => void;
  title?: string;
  description?: string;
}
type Integration = IntegrationItem;
type Connection = { status: Status; detail?: string };
const accessIcon: Record<Access["kind"], LucideIcon> = { read: Eye, write: PenLine, sync: RefreshCw };
const phaseLabel: Record<Status, string> = { idle: "Conectar", connecting: "Conectando", connected: "Conectada" };
const DISCONNECT_MS = 650;

const enter = [...motionTokens.ease.enter] as [number, number, number, number];
const standard = [...motionTokens.ease.standard] as [number, number, number, number];
const quick: Transition = { duration: motionTokens.duration.instant };
const fadeOut: TargetAndTransition = { opacity: 0, transition: quick };
const shown: TargetAndTransition = { opacity: 1, x: 0, y: 0, scale: 1, filter: "blur(0px)" };
const textIn: TargetAndTransition = { opacity: 0, y: "0.35em", filter: `blur(${motionTokens.blur.soft}px)` };
const textOut: TargetAndTransition = { opacity: 0, y: "-0.3em", filter: `blur(${motionTokens.blur.subtle}px)`, transition: { duration: motionTokens.duration.fast, ease: standard } };
const textEnter: Transition = { duration: motionTokens.duration.standard, ease: enter };
/** Transforms ride the spring; opacity and blur tween so blur never overshoots below zero. */
const springWithFade = (spring: Transition, delay = 0): Transition => ({ ...spring, delay, opacity: { duration: motionTokens.duration.standard, ease: enter, delay }, filter: { duration: motionTokens.duration.standard, ease: enter, delay } });
const cardIn: TargetAndTransition = { opacity: 0, filter: `blur(${motionTokens.blur.soft}px)` };
const cardOut: TargetAndTransition = { opacity: 0, filter: `blur(${motionTokens.blur.soft}px)`, transition: { duration: motionTokens.duration.fast, ease: standard } };
const cardMove: Transition = { ...springWithFade(motionTokens.spring.smooth), layout: motionTokens.spring.smooth };
/** A later count rises from below and an earlier one drops from above, like an odometer. Reduced motion keeps the same resting state. */
const roll: Variants = {
  enter: (direction: number) => ({ opacity: 0, y: `${direction * .75}em`, filter: `blur(${motionTokens.blur.subtle}px)` }),
  center: { opacity: 1, y: 0, filter: "blur(0px)", transition: springWithFade(motionTokens.spring.snappy) },
  exit: (direction: number) => ({ opacity: 0, y: `${direction * -.75}em`, filter: `blur(${motionTokens.blur.subtle}px)`, transition: { duration: motionTokens.duration.fast, ease: standard } }),
};
const rollReduced: Variants = { enter: { opacity: 0 }, center: { opacity: 1, y: 0, filter: "blur(0px)", transition: quick }, exit: fadeOut };

/** Outgoing copies are hidden from assistive tech while they leave, so only the current text is read. */
function Swap(props: HTMLMotionProps<"span">) {
  const present = useIsPresent();
  return <motion.span {...props} aria-hidden={present ? props["aria-hidden"] : true} />;
}

/** Changing text rises in with a small blur while the old copy lifts away. */
function RiseText({ swapKey, reduce, className, children }: { swapKey: string; reduce: boolean; className?: string; children: ReactNode }) {
  return <AnimatePresence mode="popLayout" initial={false}>
    <Swap key={swapKey} className={className} initial={reduce ? { opacity: 0 } : textIn} animate={shown} exit={reduce ? fadeOut : textOut} transition={reduce ? quick : textEnter}>{children}</Swap>
  </AnimatePresence>;
}

function RollingCount({ value, reduce }: { value: number; reduce: boolean }) {
  const [previous, setPrevious] = useState(value);
  const [direction, setDirection] = useState(1);
  if (previous !== value) { setPrevious(value); setDirection(value > previous ? 1 : -1); }
  return <span className={styles.count} aria-hidden="true">
    <AnimatePresence mode="popLayout" initial={false} custom={direction}>
      <motion.span key={value} custom={direction} variants={reduce ? rollReduced : roll} initial="enter" animate="center" exit="exit">{value}</motion.span>
    </AnimatePresence>
  </span>;
}

/** The tick draws itself once the connection lands. */
function DrawnCheck({ reduce }: { reduce: boolean }) {
  return <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={reduce ? false : { pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ pathLength: { duration: motionTokens.duration.considered, ease: enter, delay: .1 }, opacity: { duration: motionTokens.duration.instant / 2, delay: .1 } }} />
  </svg>;
}

/** Springs the label slot to the width of each new phase, so the control morphs instead of snapping. Passive resizes, like a late web font, follow at once. */
function useMorphWidth(reduce: boolean) {
  const width = useMotionValue<number | "auto">("auto");
  const [node, setNode] = useState<HTMLSpanElement | null>(null);
  useEffect(() => {
    if (!node || typeof ResizeObserver === "undefined") return;
    let phase: string | null = null;
    let sizing: AnimationPlaybackControls | undefined;
    const observer = new ResizeObserver(([entry]) => {
      const next = entry?.borderBoxSize?.[0]?.inlineSize ?? node.offsetWidth;
      const morph = phase !== null && phase !== node.dataset.phase && !reduce && typeof width.get() === "number";
      phase = node.dataset.phase ?? null;
      sizing?.stop();
      if (morph) sizing = animate(width, next, motionTokens.spring.morph);
      else width.jump(next);
    });
    observer.observe(node);
    return () => { observer.disconnect(); sizing?.stop(); };
  }, [node, reduce, width]);
  return [width, setNode] as const;
}

/** Connect morphs through Connecting into Connected. The pill keeps one shape the whole way; only its width, icon, label, and tint change. */
function ConnectControl({ name, status, reduce, onConnect, buttonRef }: { name: string; status: Status; reduce: boolean; onConnect: () => void; buttonRef?: Ref<HTMLButtonElement> }) {
  const [width, measure] = useMorphWidth(reduce);
  const icon = status === "idle" ? <Plus size={15} strokeWidth={1.75} aria-hidden="true" /> : status === "connecting" ? <span className={styles.spinner} aria-hidden="true" /> : <DrawnCheck reduce={reduce} />;
  return <motion.div className={styles.connect} data-status={status} whileTap={status === "idle" && !reduce ? { scale: .97 } : undefined} transition={motionTokens.spring.snappy}>
    <motion.span className={styles.connectSlot} style={{ width }}>
      <span ref={measure} className={styles.connectContent} data-phase={status} aria-hidden={status === "connected" ? undefined : true}>
        <AnimatePresence mode="popLayout" initial={false}>
          <Swap key={status} className={styles.connectPhase} initial={reduce ? { opacity: 0 } : textIn} animate={shown} exit={reduce ? fadeOut : textOut} transition={reduce ? quick : textEnter}>
            <span className={styles.phaseIcon}>{icon}</span>{phaseLabel[status]}
          </Swap>
        </AnimatePresence>
      </span>
    </motion.span>
    {status !== "connected" ? <button ref={buttonRef} type="button" className={styles.connectHit} aria-label={status === "connecting" ? `Conectando ${name}` : `Conectar ${name}`} aria-busy={status === "connecting" || undefined} onClick={() => { if (status === "idle") onConnect(); }} /> : null}
  </motion.div>;
}

interface CardProps {
  item: Integration;
  connection: Connection;
  categoryLabel: Record<string, string>;
  reduce: boolean;
  layoutKey: string;
  descriptionId: string;
  onConnect: (item: Integration) => void;
  onOpen: (item: Integration, from: HTMLElement) => void;
  registerTrigger: (id: string, node: HTMLButtonElement | null) => void;
  ref?: Ref<HTMLLIElement>;
}

function IntegrationCard({ item, connection, categoryLabel, reduce, layoutKey, descriptionId, onConnect, onOpen, registerTrigger, ref }: CardProps) {
  const configureRef = useRef<HTMLButtonElement>(null);
  const openRef = useRef<HTMLButtonElement | null>(null);
  const followFocus = useRef(false);
  const connected = connection.status === "connected";
  // The Connect button leaves once the connection lands, so keyboard focus moves on to Configure instead of falling to the page.
  useEffect(() => {
    if (!connected || !followFocus.current) return;
    followFocus.current = false;
    if (document.activeElement && document.activeElement !== document.body) return;
    configureRef.current?.focus({ preventScroll: true });
    // On narrow rows Configure is hidden and the row itself opens settings, so focus lands on its name.
    if (document.activeElement !== configureRef.current) openRef.current?.focus({ preventScroll: true });
  }, [connected]);
  return <motion.li ref={ref} className={styles.card} data-status={connection.status} layout={reduce ? false : "position"} layoutDependency={layoutKey} initial={reduce ? { opacity: 0 } : cardIn} animate={shown} exit={reduce ? fadeOut : cardOut} transition={reduce ? quick : cardMove}>
    <span className={styles.cardIcon} aria-hidden="true">{item.icon}</span>
    <div className={styles.cardBody}>
      <div className={styles.cardTitle}>
        <h3 className={styles.cardName}><button ref={node => { openRef.current = node; registerTrigger(item.id, node); }} type="button" className={styles.cardOpen} aria-haspopup="dialog" aria-describedby={descriptionId} onClick={event => onOpen(item, event.currentTarget)}>{item.name}</button></h3>
        <span className={styles.cardCategory}>{categoryLabel[item.category] ?? item.category}</span>
      </div>
      <p id={descriptionId} className={styles.cardText}>{item.description}</p>
    </div>
    {/* Configure sits before the pill so it can slide out of it without pushing the pill; the pill keeps its place at the row edge. */}
    <div className={styles.cardActions}>
      <AnimatePresence initial={false}>
        {connected ? <motion.span key="configure" className={styles.configure} initial={reduce ? { opacity: 0 } : { opacity: 0, x: 8, filter: `blur(${motionTokens.blur.soft}px)` }} animate={shown} exit={reduce ? fadeOut : { opacity: 0, filter: `blur(${motionTokens.blur.subtle}px)`, transition: { duration: motionTokens.duration.fast, ease: standard } }} transition={reduce ? quick : springWithFade(motionTokens.spring.snappy, .14)}>
          <Button ref={configureRef} type="button" variant="ghost" size="sm" aria-haspopup="dialog" aria-label={`Ver ${item.name}`} onClick={event => onOpen(item, event.currentTarget)}>Ver</Button>
        </motion.span> : null}
      </AnimatePresence>
      <ConnectControl name={item.name} status={connection.status} reduce={reduce} onConnect={() => { followFocus.current = true; onConnect(item); }} />
    </div>
  </motion.li>;
}

interface SheetProps {
  item: Integration;
  connection: Connection;
  reduce: boolean;
  onConnect: (item: Integration) => void;
  onDisconnect?: (item: Integration) => void;
  onManage: (item: Integration) => void;
}

function IntegrationSheet({ item, connection, reduce, onConnect, onDisconnect, onManage }: SheetProps) {
  const id = useId();
  const connectRef = useRef<HTMLButtonElement>(null);
  const manageRef = useRef<HTMLButtonElement>(null);
  const followFocus = useRef(false);
  const { status, detail } = connection;
  // El foco sigue al cambio: a «Gestionar» al conectar, de vuelta a «Conectar» al desconectar.
  useEffect(() => {
    if (!followFocus.current || status === "connecting") return;
    followFocus.current = false;
    (status === "connected" ? manageRef : connectRef).current?.focus({ preventScroll: true });
  }, [status]);
  const meta = status === "connected" ? (detail ?? "Conectada") : status === "connecting" ? `Abriendo ${item.name}…` : "Aún sin conectar";
  return <div className={styles.sheet}>
    <div className={styles.sheetStatus}>
      <ConnectControl name={item.name} status={status} reduce={reduce} buttonRef={connectRef} onConnect={() => { followFocus.current = true; onConnect(item); }} />
      <p className={styles.sheetMeta}><RiseText swapKey={`${status}-${detail ?? ""}`} reduce={reduce}>{meta}</RiseText></p>
    </div>
    <section className={styles.sheetSection} aria-labelledby={`${id}-access`}>
      <h3 id={`${id}-access`}>Acceso</h3>
      <p className={styles.sheetLead}><RiseText swapKey={status === "connected" ? "granted" : "requested"} reduce={reduce}>{status === "connected" ? "Con esta conexión, Matrix puede" : "Al conectarla, Matrix podrá"}</RiseText></p>
      <ul className={styles.accessList} role="list">
        {item.access.map(access => { const Icon = accessIcon[access.kind]; return <li key={access.text}><Icon size={16} strokeWidth={1.75} aria-hidden="true" /><span>{access.text}</span></li>; })}
      </ul>
    </section>
    <AnimatePresence initial={false}>
      {status === "connected" ? <motion.div key="settings" className={styles.settingsFrame} initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={reduce ? fadeOut : { height: 0, opacity: 0, transition: { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.fast, ease: standard } } }} transition={reduce ? quick : { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.standard, ease: enter, delay: .06 } }}>
        <div className={styles.settings}>
          {item.manageHref ? <div className={styles.frequency}>
            <Button ref={manageRef} type="button" variant="secondary" size="sm" className={styles.manage} onClick={() => onManage(item)}>Gestionar<ArrowUpRight size={15} strokeWidth={1.75} aria-hidden="true" /></Button>
          </div> : null}
          {item.canDisconnect && onDisconnect ? <div className={styles.dangerZone}>
            <HoldToConfirm label="Mantén para desconectar" confirmedLabel="Desconectada" icon={<Unplug size={16} strokeWidth={1.75} />} onConfirm={() => { followFocus.current = true; onDisconnect(item); }} />
            <p>Matrix borra la credencial guardada y deja de usar {item.name}.</p>
          </div> : null}
        </div>
      </motion.div> : null}
    </AnimatePresence>
  </div>;
}

/** Follows the grid's height: after a filter or search changes the rows, it springs from the old height to the new one, then returns to auto. It clips only while moving. */
function useAutoHeight(morphKey: string, reduce: boolean) {
  const frame = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const height = useMotionValue<number | "auto">("auto");
  const changedAt = useRef(0);
  useLayoutEffect(() => { changedAt.current = performance.now(); }, [morphKey]);
  useEffect(() => {
    const node = content.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    let last: number | undefined;
    let controls: AnimationPlaybackControls | undefined;
    const settle = () => { height.jump("auto"); if (frame.current) frame.current.style.overflow = ""; };
    const observer = new ResizeObserver(([entry]) => {
      const next = entry?.borderBoxSize?.[0]?.blockSize ?? node.offsetHeight;
      const current = height.get();
      const from = typeof current === "number" ? current : last;
      last = next;
      controls?.stop();
      if (reduce || from === undefined || Math.abs(from - next) < .5 || performance.now() - changedAt.current > 200) return settle();
      // Pin the old height before this frame paints, then spring to the new one.
      if (frame.current) Object.assign(frame.current.style, { overflow: "clip", height: `${from}px` });
      controls = animate(height, [from, next], { ...motionTokens.spring.smooth, onComplete: settle });
    });
    observer.observe(node);
    return () => { observer.disconnect(); controls?.stop(); };
  }, [height, reduce]);
  return { frame, content, height };
}

export function Integrations({ items: integrations, categories, onDisconnect, onNavigate = href => window.location.assign(href), title = "Integraciones", description = "El estado de cada conexión de Matrix con servicios externos." }: IntegrationsProps) {
  const id = useId();
  const reduce = !!useReducedMotion();
  const fromProps = () => Object.fromEntries(integrations.map(item => [item.id, { status: item.connected ? "connected" : "idle", detail: item.detail } as Connection]));
  const [connections, setConnections] = useState<Record<string, Connection>>(fromProps);
  const [synced, setSynced] = useState(integrations);
  if (synced !== integrations) { setSynced(integrations); setConnections(fromProps()); }
  const categoryLabel = Object.fromEntries(categories.map(c => [c.id, c.label])) as Record<string, string>;
  const filters: { value: Filter; label: string }[] = [{ value: "all", label: "Todas" }, { value: "connected", label: "Conectadas" }, ...categories.filter(c => integrations.some(i => i.category === c.id)).map(c => ({ value: c.id, label: c.label }))];
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [detailId, setDetailId] = useState(integrations[0].id);
  const [feedback, setFeedback] = useState("Elige una integración para ver qué puede hacer Matrix con ella");
  const timers = useRef(new Map<string, number>());
  const triggers = useRef(new Map<string, HTMLButtonElement>());
  const filterButtons = useRef(new Map<Filter, HTMLButtonElement>());
  const returnFocus = useRef<HTMLElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(timer => window.clearTimeout(timer));
  }, []);

  const needle = query.trim().toLowerCase();
  const matches = (item: Integration) => !needle || `${item.name} ${categoryLabel[item.category] ?? ""} ${item.description}`.toLowerCase().includes(needle);
  const inFilter = (item: Integration, value: Filter) => value === "all" || (value === "connected" ? connections[item.id].status === "connected" : item.category === value);
  const visible = integrations.filter(item => inFilter(item, filter) && matches(item));
  const counts = Object.fromEntries(filters.map(option => [option.value, integrations.filter(item => inFilter(item, option.value)).length])) as Record<Filter, number>;
  const layoutKey = visible.map(item => item.id).join();
  const detail = integrations.find(item => item.id === detailId) ?? integrations[0];
  const { frame, content, height } = useAutoHeight(layoutKey, reduce);

  function update(itemId: string, patch: Partial<Connection>) {
    setConnections(current => ({ ...current, [itemId]: { ...current[itemId], ...patch } }));
  }

  function schedule(key: string, delay: number, run: () => void) {
    window.clearTimeout(timers.current.get(key));
    timers.current.set(key, window.setTimeout(() => { timers.current.delete(key); run(); }, delay));
  }

  function connect(item: Integration) {
    if (connections[item.id].status !== "idle") return;
    update(item.id, { status: "connecting" });
    setFeedback(`Abriendo ${item.name}`);
    // La píldora dice «Conectando» un instante antes de salir hacia el OAuth o el formulario.
    schedule(item.id, 450, () => onNavigate(item.connectHref));
  }

  function disconnect(item: Integration) {
    if (!onDisconnect) return;
    // El botón de mantener muestra su estado final un momento antes de que se plieguen los ajustes.
    void onDisconnect(item.id).then(
      () => schedule(item.id, DISCONNECT_MS, () => { update(item.id, { status: "idle", detail: undefined }); setFeedback(`${item.name} desconectada`); }),
      () => setFeedback(`No se pudo desconectar ${item.name}`),
    );
  }

  function manage(item: Integration) {
    if (item.manageHref) onNavigate(item.manageHref);
  }

  function describe(value: Filter, text: string) {
    const count = integrations.filter(item => inFilter(item, value) && (!text || `${item.name} ${categoryLabel[item.category] ?? ""} ${item.description}`.toLowerCase().includes(text))).length;
    if (text) return `${count} ${count === 1 ? "resultado" : "resultados"} para «${text}»`;
    return value === "all" ? `Mostrando ${count} integraciones` : `Mostrando ${count} ${value === "connected" ? "conectadas" : `de ${(categoryLabel[value] ?? value).toLowerCase()}`}`;
  }

  function choose(value: Filter) {
    setFilter(value);
    setFeedback(describe(value, needle));
  }

  function search(value: string) {
    setQuery(value);
    setFeedback(describe(filter, value.trim().toLowerCase()));
  }

  function onFilterKey(event: KeyboardEvent<HTMLDivElement>) {
    const index = filters.findIndex(option => option.value === filter);
    const moves: Record<string, number> = { ArrowRight: index + 1, ArrowDown: index + 1, ArrowLeft: index - 1, ArrowUp: index - 1, Home: 0, End: filters.length - 1 };
    if (!(event.key in moves)) return;
    event.preventDefault();
    const next = filters[(moves[event.key] + filters.length) % filters.length].value;
    choose(next);
    filterButtons.current.get(next)?.focus();
  }

  function openDetail(item: Integration, from: HTMLElement) {
    returnFocus.current = from;
    setDetailId(item.id);
    setOpen(true);
  }

  function registerTrigger(itemId: string, node: HTMLButtonElement | null) {
    if (node) triggers.current.set(itemId, node);
    else triggers.current.delete(itemId);
  }

  // The panel was not opened by a Radix trigger, so focus goes back to whatever opened it, or the card if that control has since left.
  function restoreFocus(event: Event) {
    event.preventDefault();
    const origin = returnFocus.current?.isConnected ? returnFocus.current : triggers.current.get(detailId) ?? titleRef.current;
    origin?.focus({ preventScroll: true });
  }

  function resetView() {
    if (needle) { setQuery(""); setFeedback(describe(filter, "")); searchRef.current?.focus(); return; }
    choose("all");
    filterButtons.current.get("all")?.focus();
  }

  return (
    <section className={styles.root} aria-labelledby={`${id}-title`}>
      <header className={styles.header}>
        <div className={styles.intro}>
          <h2 id={`${id}-title`} ref={titleRef} tabIndex={-1}>{title}</h2>
          <p>{description}</p>
        </div>
        <div className={styles.search}>
          <SearchField ref={searchRef} label="Buscar integraciones" placeholder="Busca por nombre o categoría" autoComplete="off" value={query} onValueChange={search} />
        </div>
      </header>

      <LayoutGroup id={id}>
        <motion.div className={styles.filters} role="radiogroup" aria-label="Filtrar integraciones" onKeyDown={onFilterKey} layoutScroll>
          {filters.map(option => {
            const selected = option.value === filter;
            return <button key={option.value} ref={node => { if (node) filterButtons.current.set(option.value, node); else filterButtons.current.delete(option.value); }} type="button" role="radio" aria-checked={selected} aria-label={`${option.label}, ${counts[option.value]}`} tabIndex={selected ? 0 : -1} className={styles.filter} onClick={event => { choose(option.value); event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduce ? "auto" : "smooth" }); }}>
              {selected ? <motion.span layoutId="filter-highlight" className={styles.highlight} style={{ borderRadius: 14 }} transition={reduce ? { duration: 0 } : motionTokens.spring.morph} /> : null}
              <span className={styles.filterLabel}>{option.label}</span>
              <RollingCount value={counts[option.value]} reduce={reduce} />
            </button>;
          })}
        </motion.div>
      </LayoutGroup>

      <motion.div ref={frame} className={styles.frame} style={{ height }}>
        <div ref={content} className={styles.content}>
          <ul className={styles.list} role="list" aria-label="Integraciones">
            <AnimatePresence mode="popLayout" initial={false}>
              {visible.map(item => <IntegrationCard key={item.id} item={item} connection={connections[item.id]} categoryLabel={categoryLabel} reduce={reduce} layoutKey={layoutKey} descriptionId={`${id}-${item.id}-description`} onConnect={connect} onOpen={openDetail} registerTrigger={registerTrigger} />)}
            </AnimatePresence>
          </ul>
          <AnimatePresence mode="popLayout" initial={false}>
            {visible.length === 0 ? <motion.div key={needle ? "no-results" : "none-connected"} className={styles.empty} initial={reduce ? { opacity: 0 } : textIn} animate={shown} exit={fadeOut} transition={reduce ? quick : textEnter}>
              <p>{needle ? `Ninguna integración coincide con «${query.trim()}»` : "Nada conectado todavía"}</p>
              <span>{needle ? "Prueba con un nombre o una categoría, como IA." : "Conecta un servicio y aparecerá aquí."}</span>
              <Button type="button" variant="secondary" size="sm" onClick={resetView}>{needle ? "Borrar búsqueda" : "Ver todas"}</Button>
            </motion.div> : null}
          </AnimatePresence>
        </div>
      </motion.div>

      <footer className={styles.srOnly}>
        <p role="status" aria-live="polite"><RiseText swapKey={feedback} reduce={reduce}>{feedback}</RiseText></p>
      </footer>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent side="right" title={detail.name} description={detail.description} onCloseAutoFocus={restoreFocus}>
          <IntegrationSheet key={detail.id} item={detail} connection={connections[detail.id]} reduce={reduce} onConnect={connect} onDisconnect={onDisconnect ? disconnect : undefined} onManage={manage} />
        </DrawerContent>
      </Drawer>
    </section>
  );
}

export default Integrations;
