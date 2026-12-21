"use client";

import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, ChevronDown, ChevronLeft, ChevronRight, Gauge, Layers } from "lucide-react";
import { motionTokens } from "../../lib/motion-tokens";
import { effortFor, effortHint, effortLabel, formatTokens, sampleFeatured, sampleModels, sampleProviders, type Effort, type PickerModel, type PickerProvider } from "./model-picker-data";
import styles from "./model-picker.module.css";

export type { Capability, Effort, PickerModel, PickerProvider } from "./model-picker-data";
export { sampleFeatured, sampleModels, sampleProviders } from "./model-picker-data";

const { spring, duration, ease } = motionTokens;
/** Moves, resizes and swaps settle without overshoot, so nothing wobbles. */
const settle = { ...motionTokens.spring.snappy } as const;
const standard = [...ease.standard] as [number, number, number, number];
type Page = "main" | "effort" | "more";
const formatPrice = (value: number) => `$${value.toFixed(2)}`;
const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");

export interface ModelPickerProps {
  /** The catalog. Defaults to the October 2026 sample lineup; Anthropic prices are real, the rest are sample values. */
  models?: PickerModel[];
  /** Providers, in the order More models groups them. Defaults to the eight sample providers. */
  providers?: PickerProvider[];
  /** Model ids listed at the top of the menu, in order. Every other model sits under More models. */
  featured?: string[];
  /** The chosen model id (controlled). */
  value?: string;
  defaultValue?: string;
  onValueChange?: (id: string, model: PickerModel) => void;
  /** Effort for the chosen model (controlled). A level the model does not accept snaps to the nearest one it does. */
  effort?: Effort;
  defaultEffort?: Effort;
  onEffortChange?: (effort: Effort) => void;
  /** Whether the menu is open (controlled). */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Shows the review under the trigger: what the chosen model is for, its context, price and effort. Defaults to true. */
  showSummary?: boolean;
  className?: string;
}

function useControllable<T>(value: T | undefined, fallback: T, onChange?: (next: T) => void) {
  const [inner, setInner] = useState(fallback);
  const controlled = value !== undefined;
  const current = controlled ? value : inner;
  const set = useCallback((next: T) => { if (!controlled) setInner(next); onChange?.(next); }, [controlled, onChange]);
  return [current, set] as const;
}

/** The model's own mark (Claude, Grok), falling back to the provider's. Mono marks take the brand color when one is set. */
function ModelMark({ model, provider, className }: { model: PickerModel; provider?: PickerProvider; className?: string }) {
  const Mark = model.mark ?? provider?.mark;
  const color = model.mark ? model.color : provider?.color;
  if (!Mark) return <span className={cx(styles.letter, className)} aria-hidden="true">{model.name[0]}</span>;
  return <Mark className={cx(styles.mark, className)} style={color ? { color } : undefined} aria-hidden="true" focusable="false" />;
}

/** A value that changes crossfades in place: the old text fades out fast while the new one fades in. */
function Swap({ children, reduced }: { children: string; reduced: boolean }) {
  return <span className={styles.swap}>
    <AnimatePresence initial={false} mode="popLayout">
      <motion.span key={children} initial={reduced ? false : { opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.instant, ease: standard } }}
        transition={{ duration: reduced ? 0 : duration.fast, ease: standard }}>{children}</motion.span>
    </AnimatePresence>
  </span>;
}

/* ---------------------------------------------------------------------------------------------------------------
 * Trigger: the mark crossfades and the width springs to the new name, so a switch never snaps the pill.
 * ------------------------------------------------------------------------------------------------------------- */

function TriggerLabel({ model, provider, level, reduced }: { model: PickerModel; provider?: PickerProvider; level?: Effort; reduced: boolean }) {
  const measure = useRef<HTMLSpanElement>(null);
  const measuredKey = useRef<string | null>(null);
  const [size, setSize] = useState<{ width: number | "auto"; animate: boolean }>({ width: "auto", animate: false });
  const key = `${model.id}|${level ?? ""}`;

  useLayoutEffect(() => {
    const node = measure.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const current = node.dataset.key ?? "";
      // Only a change of model or effort morphs; the first measure and font swaps settle instantly.
      const animate = measuredKey.current !== null && measuredKey.current !== current;
      measuredKey.current = current;
      setSize({ width: Math.ceil(entry.borderBoxSize?.[0]?.inlineSize ?? node.offsetWidth), animate });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const text = (hidden?: boolean) => <>
    <span className={styles.triggerName}>{model.name}</span>
    {level && <span className={styles.triggerEffort} aria-hidden={hidden || undefined}>{effortLabel[level]}</span>}
  </>;

  return <>
    <span className={styles.triggerMark} aria-hidden="true">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span key={model.id} className={styles.triggerMarkLayer}
          initial={reduced ? { opacity: 0 } : { opacity: 0, scale: .9 }} animate={{ opacity: 1, scale: 1 }}
          exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, transition: { duration: motionTokens.duration.instant, ease: standard } }}
          transition={reduced ? { duration: 0 } : { duration: duration.fast, ease: standard }}>
          <ModelMark model={model} provider={provider} />
        </motion.span>
      </AnimatePresence>
    </span>
    <motion.span className={styles.triggerText} initial={false} animate={{ width: size.width }}
      transition={size.animate && !reduced ? settle : { duration: 0 }}>
      <span ref={measure} data-key={key} className={cx(styles.triggerInner, styles.measure)} aria-hidden="true">{text(true)}</span>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span key={key} className={styles.triggerInner}
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }}
          exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, transition: { duration: motionTokens.duration.instant, ease: standard } }}
          transition={reduced ? { duration: 0 } : { duration: duration.fast, ease: standard }}>
          {text()}
        </motion.span>
      </AnimatePresence>
    </motion.span>
  </>;
}

/* ---------------------------------------------------------------------------------------------------------------
 * One highlight per menu surface. It glides between items for the pointer and jumps for the keyboard, so moving
 * through the list never flickers row by row.
 * ------------------------------------------------------------------------------------------------------------- */

function useGlide(reduced: boolean, resetKey?: string) {
  const [box, setBox] = useState<{ top: number; height: number; glide: boolean } | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const pointer = useRef(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // A new page of items starts without a highlight, so it never glides in from a row that is gone.
  const [shownKey, setShownKey] = useState(resetKey);
  if (shownKey !== resetKey) { setShownKey(resetKey); setBox(null); }

  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    const item = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('[role^="menuitem"]') : null;
    if (item && item.offsetParent !== container.current) return;
    window.clearTimeout(timer.current);
    if (!item) {
      // A short grace period keeps the highlight gliding across separators and labels.
      timer.current = window.setTimeout(() => setBox(null), pointer.current ? 70 : 0);
      return;
    }
    const glide = pointer.current;
    setBox(current => ({ top: item.offsetTop, height: item.offsetHeight, glide: glide && current !== null }));
  };

  const highlight = <motion.span className={styles.highlight} aria-hidden="true" initial={false}
    animate={box ? { y: box.top, height: box.height, opacity: 1 } : { opacity: 0 }}
    transition={{ default: box?.glide && !reduced ? settle : { duration: 0 }, opacity: { duration: reduced ? 0 : duration.instant } }} />;

  const handlers = {
    onFocus,
    onPointerMoveCapture: () => { pointer.current = true; },
    onKeyDownCapture: () => { pointer.current = false; },
  };
  return { container, highlight, handlers };
}

/** Springs its height to the content, so a page change inside the menu never resizes it in one frame. */
function AutoHeight({ children, reduced }: { children: ReactNode; reduced: boolean }) {
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | "auto">("auto");
  useLayoutEffect(() => {
    const node = inner.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setHeight(node.offsetHeight));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return <motion.div className={styles.autoHeight} initial={false} animate={{ height }} transition={reduced ? { duration: 0 } : spring.smooth}>
    <div ref={inner}>{children}</div>
  </motion.div>;
}

function MenuSurface({ children, reduced, page, listId, onCloseAutoFocus, onKeyDown }: { children: ReactNode; reduced: boolean; page: string; listId: string; onCloseAutoFocus: (event: Event) => void; onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void }) {
  const { container, highlight, handlers } = useGlide(reduced, page);
  return <Menu.Portal>
    <Menu.Content className={styles.menu} align="center" sideOffset={8} collisionPadding={12} loop onCloseAutoFocus={onCloseAutoFocus} onKeyDown={onKeyDown} {...handlers}>
      <AutoHeight reduced={reduced}>
        <div ref={container} id={listId} className={styles.list} data-page={page}>
          {highlight}
          {children}
        </div>
      </AutoHeight>
    </Menu.Content>
  </Menu.Portal>;
}

function SubSurface({ children, reduced, className, label }: { children: ReactNode; reduced: boolean; className?: string; label: string }) {
  const { container, highlight, handlers } = useGlide(reduced);
  return <Menu.Portal>
    <Menu.SubContent className={cx(styles.menu, className)} sideOffset={8} alignOffset={-7} collisionPadding={12} loop aria-label={label} {...handlers}>
      <div ref={container} className={styles.list}>
        {highlight}
        {children}
      </div>
    </Menu.SubContent>
  </Menu.Portal>;
}

/** Phones and narrow frames get in-menu pages instead of side submenus, which would leave the screen. */
const NARROW_QUERY = "(max-width: 640px)";
function useNarrow() {
  return useSyncExternalStore(
    notify => { const query = window.matchMedia(NARROW_QUERY); query.addEventListener("change", notify); return () => query.removeEventListener("change", notify); },
    () => window.matchMedia(NARROW_QUERY).matches,
    () => false,
  );
}

/* ---------------------------------------------------------------------------------------------------------------
 * Block
 * ------------------------------------------------------------------------------------------------------------- */

/**
 * A model picker for an AI product: one quiet pill that opens a short menu of featured models, an effort submenu for
 * reasoning models and every other model under More models. Choosing one closes the menu, morphs the pill to the new
 * model and updates the review below it.
 */
export function ModelPicker({
  models: modelsProp, providers: providersProp, featured: featuredProp, value, defaultValue, onValueChange,
  effort: effortProp, defaultEffort, onEffortChange, open: openProp, defaultOpen = false, onOpenChange, showSummary = true, className,
}: ModelPickerProps) {
  const reduced = !!useReducedMotion();
  const models = modelsProp ?? sampleModels;
  const providers = providersProp ?? sampleProviders;
  const featuredIds = featuredProp ?? (modelsProp ? models.slice(0, 4).map(model => model.id) : sampleFeatured);
  const providerById = useMemo(() => new Map(providers.map(provider => [provider.id, provider])), [providers]);

  const [selectedId, setSelected] = useControllable(value, defaultValue ?? featuredIds[0] ?? models[0]?.id ?? "");
  const selected = models.find(model => model.id === selectedId) ?? models[0];
  const [effortRaw, setEffort] = useControllable<Effort>(effortProp, defaultEffort ?? (selected && effortFor(selected, undefined)) ?? "medium", onEffortChange);
  const [open, setOpen] = useControllable(openProp, defaultOpen, onOpenChange);
  const [change, setChange] = useState<{ text: string; key: number } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const changeCount = useRef(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const lastInput = useRef<"pointer" | "keyboard">("pointer");
  const narrow = useNarrow();
  const [page, setPage] = useState<Page>("main");
  /** Set once someone moves between pages, so opening the menu never plays a page transition. */
  const [paged, setPaged] = useState(false);
  const previousPage = useRef<Page>("main");
  const listId = useId();

  const changeOpen = (next: boolean) => { if (next) { setPage("main"); setPaged(false); previousPage.current = "main"; } setOpen(next); };

  // A new page focuses its first item; going back focuses the row you came from.
  useEffect(() => {
    if (!open || page === previousPage.current) return;
    const from = previousPage.current;
    previousPage.current = page;
    const frame = requestAnimationFrame(() => {
      const list = document.getElementById(listId);
      const target = page === "main"
        ? list?.querySelector<HTMLElement>(`[data-row="${from}"]`)
        : list?.querySelector<HTMLElement>('[role="menuitemradio"][data-state="checked"]') ?? list?.querySelector<HTMLElement>('[role="menuitemradio"]');
      target?.focus({ preventScroll: false });
      target?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [page, open, listId]);

  // Radix returns focus to the pill on close. After a pointer choice it should not draw the keyboard ring.
  useEffect(() => {
    const onPointer = () => { lastInput.current = "pointer"; };
    const onKey = () => { lastInput.current = "keyboard"; };
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("keydown", onKey, true);
    return () => { window.removeEventListener("pointerdown", onPointer, true); window.removeEventListener("keydown", onKey, true); };
  }, []);
  const onCloseAutoFocus = (event: Event) => {
    if (lastInput.current !== "pointer") return;
    event.preventDefault();
    triggerRef.current?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
  };

  const featured = featuredIds.map(id => models.find(model => model.id === id)).filter((model): model is PickerModel => !!model);
  const featuredSet = new Set(featured.map(model => model.id));
  const groups = providers.map(provider => ({ provider, models: models.filter(model => model.provider === provider.id && !featuredSet.has(model.id)) })).filter(group => group.models.length);
  const ungrouped = models.filter(model => !featuredSet.has(model.id) && !providerById.has(model.provider));

  // The confirmation under the review fades out on its own.
  useEffect(() => {
    if (!change) return;
    const timer = window.setTimeout(() => setChange(null), 2600);
    return () => window.clearTimeout(timer);
  }, [change]);

  if (!selected) return null;
  const level = effortFor(selected, effortRaw);
  const provider = providerById.get(selected.provider);
  const inMore = !featuredSet.has(selected.id);

  const choose = (id: string) => {
    const model = models.find(item => item.id === id);
    if (!model || id === selected.id) return;
    const nextLevel = effortFor(model, effortRaw);
    setSelected(id);
    onValueChange?.(id, model);
    if (nextLevel && nextLevel !== effortRaw) setEffort(nextLevel);
    setChange({ text: `Switched from ${selected.name}`, key: ++changeCount.current });
    setAnnouncement(`Now using ${model.name}${nextLevel ? `, ${effortLabel[nextLevel].toLowerCase()} effort` : ""}`);
  };

  const chooseEffort = (next: string) => {
    const nextLevel = next as Effort;
    if (nextLevel === level) return;
    setEffort(nextLevel);
    setChange({ text: `Effort set to ${effortLabel[nextLevel].toLowerCase()}`, key: ++changeCount.current });
    setAnnouncement(`${selected.name}, ${effortLabel[nextLevel].toLowerCase()} effort`);
  };

  const fade = reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0, transition: { duration: 0 } }, transition: { duration: 0 } }
    : { initial: { opacity: 0, y: 4 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, transition: { duration: duration.instant, ease: standard } }, transition: { duration: duration.fast, ease: standard } };

  const effortGroup = selected.effort && level ? <Menu.RadioGroup value={level} onValueChange={chooseEffort}>
    {selected.effort.levels.map(item => <Menu.RadioItem key={item} value={item} textValue={effortLabel[item]} className={cx(styles.item, styles.effortItem)}>
      <span className={styles.itemText}>
        <span className={styles.itemName}>{effortLabel[item]}{item === selected.effort?.default && <span className={styles.default}>Por defecto</span>}</span>
        <span className={styles.itemBlurb}>{effortHint[item]}</span>
      </span>
      <Menu.ItemIndicator className={styles.check}><Check aria-hidden="true" /></Menu.ItemIndicator>
    </Menu.RadioItem>)}
  </Menu.RadioGroup> : null;

  const hasMore = groups.length > 0 || ungrouped.length > 0;
  const moreGroup = <Menu.RadioGroup value={selected.id} onValueChange={choose}>
    {[...groups, ...(ungrouped.length ? [{ provider: undefined, models: ungrouped }] : [])].map(group => <Fragment key={group.provider?.id ?? "other"}>
      <Menu.Label className={styles.groupLabel}>{group.provider?.name ?? "Otros"}</Menu.Label>
      {group.models.map(model => <Menu.RadioItem key={model.id} value={model.id} textValue={model.name} className={cx(styles.item, styles.compact)}>
        <ModelMark model={model} provider={group.provider} className={styles.compactMark} />
        <span className={styles.compactName}>{model.name}</span>
        {model.tag && <span className={styles.tag}>{model.tag}</span>}
        <Menu.ItemIndicator className={styles.check}><Check aria-hidden="true" /></Menu.ItemIndicator>
      </Menu.RadioItem>)}
    </Fragment>)}
  </Menu.RadioGroup>;

  const effortRow = level ? <>
    <Gauge className={styles.rowIcon} aria-hidden="true" />
    <span className={styles.rowLabel}>Esfuerzo</span>
    <span className={styles.rowValue}>{effortLabel[level]}</span>
    <ChevronRight className={styles.rowChevron} aria-hidden="true" />
  </> : null;
  const moreRow = <>
    <Layers className={styles.rowIcon} aria-hidden="true" />
    <span className={styles.rowLabel}>Más modelos</span>
    {inMore && <span className={styles.rowValue}>{selected.name}</span>}
    <ChevronRight className={styles.rowChevron} aria-hidden="true" />
  </>;
  const goTo = (next: Page) => (event: Event) => { event.preventDefault(); setPaged(true); setPage(next); };
  const back = (title: string) => <>
    <Menu.Item className={cx(styles.row, styles.back)} textValue="Atrás" aria-label={`Volver a todos los modelos, ${title}`} onSelect={goTo("main")}>
      <ChevronLeft className={styles.rowIcon} aria-hidden="true" />
      <span className={styles.rowLabel}>{title}</span>
    </Menu.Item>
    <Menu.Separator className={styles.separator} />
  </>;

  const mainPage = <>
    <Menu.RadioGroup value={selected.id} onValueChange={choose}>
      {featured.map((model, index) => <Menu.RadioItem key={model.id} value={model.id} textValue={model.name} className={styles.item} style={{ "--i": index } as CSSProperties}>
        <ModelMark model={model} provider={providerById.get(model.provider)} className={styles.itemMark} />
        <span className={styles.itemText}>
          <span className={styles.itemName}>{model.name}</span>
          <span className={styles.itemBlurb}>{model.blurb}</span>
        </span>
        <Menu.ItemIndicator className={styles.check}><Check aria-hidden="true" /></Menu.ItemIndicator>
      </Menu.RadioItem>)}
    </Menu.RadioGroup>

    {(effortGroup || hasMore) && <Menu.Separator className={styles.separator} />}

    {effortGroup && (narrow
      ? <Menu.Item className={styles.row} data-row="effort" textValue="Esfuerzo" onSelect={goTo("effort")}>{effortRow}</Menu.Item>
      : <Menu.Sub>
        <Menu.SubTrigger className={styles.row} textValue="Esfuerzo">{effortRow}</Menu.SubTrigger>
        <SubSurface reduced={reduced} label="Esfuerzo" className={styles.effortMenu}>{effortGroup}</SubSurface>
      </Menu.Sub>)}

    {hasMore && (narrow
      ? <Menu.Item className={styles.row} data-row="more" textValue="Más modelos" onSelect={goTo("more")}>{moreRow}</Menu.Item>
      : <Menu.Sub>
        <Menu.SubTrigger className={styles.row} textValue="Más modelos">{moreRow}</Menu.SubTrigger>
        <SubSurface reduced={reduced} label="Más modelos" className={styles.moreMenu}>{moreGroup}</SubSurface>
      </Menu.Sub>)}
  </>;

  const shown: Page = narrow ? page : "main";
  const body = shown === "effort" && effortGroup ? <>{back("Esfuerzo")}{effortGroup}</>
    : shown === "more" ? <>{back("Más modelos")}{moreGroup}</>
    : mainPage;

  // Arrow keys move between pages on phones, the way they open and close submenus on desktop.
  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!narrow) return;
    if (shown !== "main" && event.key === "ArrowLeft") { event.preventDefault(); setPaged(true); setPage("main"); return; }
    const row = (event.target as HTMLElement).dataset?.row as Page | undefined;
    if (shown === "main" && event.key === "ArrowRight" && row) { event.preventDefault(); setPaged(true); setPage(row); }
  };

  return <div className={cx(styles.root, className)}>
    <div className={styles.stage}>
      <Menu.Root open={open} onOpenChange={changeOpen}>
        <Menu.Trigger ref={triggerRef} className={styles.trigger} aria-label={`Modelo: ${selected.name}${level ? `, esfuerzo ${effortLabel[level].toLowerCase()}` : ""}. Cambiar modelo`}>
          <TriggerLabel model={selected} provider={provider} level={level} reduced={reduced} />
          <ChevronDown className={styles.chevron} aria-hidden="true" />
        </Menu.Trigger>

        <MenuSurface reduced={reduced} page={shown} listId={listId} onCloseAutoFocus={onCloseAutoFocus} onKeyDown={onMenuKeyDown}>
          <motion.div key={shown} className={styles.page}
            initial={reduced || !paged ? false : { opacity: 0, x: shown === "main" ? -12 : 12 }}
            animate={{ opacity: 1, x: 0 }} transition={{ duration: duration.fast, ease: standard }}>
            {body}
          </motion.div>
        </MenuSurface>
      </Menu.Root>

      {showSummary && <section className={styles.summary} aria-label="Selected model">
        <div className={styles.descriptionSlot}>
          <AnimatePresence initial={false} mode="popLayout">
            <motion.p key={selected.id} className={styles.description} {...fade}>{selected.description}</motion.p>
          </AnimatePresence>
        </div>
        <dl className={styles.facts}>
          <div className={styles.fact}><dt>Context</dt><dd><Swap reduced={reduced}>{`${formatTokens(selected.context)} tokens`}</Swap></dd></div>
          <div className={styles.fact}><dt>Input</dt><dd><Swap reduced={reduced}>{formatPrice(selected.price.input)}</Swap></dd></div>
          <div className={styles.fact}><dt>Output</dt><dd><Swap reduced={reduced}>{formatPrice(selected.price.output)}</Swap></dd></div>
          <div className={styles.fact}><dt>Effort</dt><dd><Swap reduced={reduced}>{level ? effortLabel[level] : "Fixed"}</Swap></dd></div>
        </dl>
        <p className={styles.note}>Prices per million tokens{models === sampleModels ? ". Non-Anthropic prices are sample values" : ""}</p>
        <div className={styles.changeSlot}>
          <AnimatePresence initial={false}>
            {change && <motion.p key={change.key} className={styles.change} {...fade}><Check aria-hidden="true" />{change.text}</motion.p>}
          </AnimatePresence>
        </div>
      </section>}
    </div>
    <p className={styles.srOnly} role="status" aria-live="polite">{announcement}</p>
  </div>;
}

export default ModelPicker;
