"use client";

import { v2Avatar } from "../../lib/v2-avatars";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent, ReactNode, RefObject } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import type { MotionValue } from "motion/react";
import { AlertCircleIcon, ArrowLeft01Icon, ArrowRight01Icon, ArrowRight02Icon, Cancel01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "../../lib/icons";
import { motionTokensV2 as motionTokens } from "../../lib/motion-tokens";
import { Avatar } from "../../avatar/avatar";
import { Button } from "../../button/button";
import SegmentedControl from "../../segmented-control/segmented-control";
import { formatGoalValue, keyResultProgress, objectiveConfidence, objectiveProgress, quarterProgress, sampleGoalQuarters } from "./goal-tracker-data";
import type { GoalCheckIn, GoalConfidence, GoalKeyResult, GoalObjective, GoalQuarter } from "./goal-tracker-data";
import styles from "./goal-tracker.module.css";

export type { GoalCheckIn, GoalConfidence, GoalKeyResult, GoalObjective, GoalOwner, GoalQuarter, GoalSource } from "./goal-tracker-data";
export { formatGoalValue, keyResultProgress, objectiveConfidence, objectiveProgress, quarterProgress, sampleGoalQuarters } from "./goal-tracker-data";

export interface GoalTrackerProps {
  /** Quarters with their objectives and key results, oldest first. Seeds the card; check-ins update it in place. Defaults to sample data. */
  quarters?: GoalQuarter[];
  /** Card heading. Defaults to "Company goals". */
  title?: string;
  /** Selected quarter id. Pair with onQuarterChange. */
  quarterId?: string;
  /** Quarter shown first when uncontrolled. Defaults to the active quarter. */
  defaultQuarterId?: string;
  onQuarterChange?: (quarterId: string) => void;
  /** Saves a weekly check-in. Throw to show the error state; the signal aborts when the person cancels. Leave it out to simulate. */
  onCheckIn?: (checkIn: GoalCheckIn, context: { signal: AbortSignal }) => Promise<void> | void;
  /** Plays one scripted check-in when the card first scrolls into view. Defaults to true with the sample data, false with your own. */
  autoPlay?: boolean;
  className?: string;
}

type Target = { quarterId: string; objectiveId: string; keyResultId: string };
type Draft = { value: string; confidence: GoalConfidence; note: string };
type Phase = "editing" | "saving" | "error";
type Recent = { keyResultId: string; delta: number; key: number };

const ease = [...motionTokens.ease.standard] as [number, number, number, number];
const spring = { ...motionTokens.spring.snappy } as const;
// motion: progress fills are chart values drawing in, slower than interface motion so the change reads.
const fill = { duration: motionTokens.duration.standard, ease };

const confidenceView: Record<GoalConfidence, { label: string; glyph: typeof Tick02Icon }> = {
  "on-track": { label: "Bien", glyph: Tick02Icon },
  "at-risk": { label: "En riesgo", glyph: AlertCircleIcon },
  "off-track": { label: "Atrasada", glyph: Cancel01Icon },
};
const confidenceOptions = (Object.keys(confidenceView) as GoalConfidence[]).map(value => ({ value, label: confidenceView[value].label }));

const sleep = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
  if (signal.aborted) return reject(signal.reason);
  const timer = window.setTimeout(resolve, ms);
  signal.addEventListener("abort", () => { window.clearTimeout(timer); reject(signal.reason); }, { once: true });
});

const parseValue = (raw: string) => {
  const cleaned = raw.replace(/[,\s$%]/g, "");
  if (!/^-?\d*\.?\d+$|^-?\d+\.$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
};

const findKeyResult = (quarters: GoalQuarter[], target: Target | null) => {
  if (!target) return null;
  const objective = quarters.find(q => q.id === target.quarterId)?.objectives.find(o => o.id === target.objectiveId);
  const kr = objective?.keyResults.find(k => k.id === target.keyResultId);
  return objective && kr ? { objective, kr } : null;
};

/**
 * A team goals card: objectives with key results, owners, confidence and progress bars, a quarter selector, and a weekly
 * check-in that updates a key result in place. Saving animates the bar and recalculates the objective. With no props it
 * shows sample Q4 2026 goals and plays one check-in.
 */
export function GoalTracker({ quarters: quartersProp, title = "Metas", quarterId, defaultQuarterId, onQuarterChange, onCheckIn, autoPlay, className }: GoalTrackerProps) {
  const uid = useId();
  const reduced = !!useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const valueInput = useRef<HTMLInputElement>(null);

  const [quarters, setQuarters] = useState<GoalQuarter[]>(() => quartersProp ?? sampleGoalQuarters);
  const initialQuarter = defaultQuarterId ?? (quarters.find(q => q.status === "active") ?? quarters[quarters.length - 1])?.id ?? "";
  const [ownQuarter, setOwnQuarter] = useState(initialQuarter);
  const selectedId = quarterId ?? ownQuarter;
  const index = Math.max(0, quarters.findIndex(q => q.id === selectedId));
  const quarter = quarters[index];
  const [direction, setDirection] = useState(1);

  const [expanded, setExpanded] = useState<Record<string, string | null>>(() => Object.fromEntries(quarters.map(q => [q.id, q.objectives[0]?.id ?? null])));
  const [target, setTarget] = useState<Target | null>(null);
  const [draft, setDraft] = useState<Draft>({ value: "", confidence: "on-track", note: "" });
  const [phase, setPhase] = useState<Phase>("editing");
  const [recent, setRecent] = useState<Recent | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [live, setLive] = useState("");
  const [seen, setSeen] = useState(false);
  const [lastHeight, setLastHeight] = useState<number>();

  const saving = useRef<AbortController | null>(null);
  const script = useRef<AbortController | null>(null);
  const focusAfter = useRef<"input" | string | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  /* Bars fill the first time the card is on screen. */
  useEffect(() => {
    const node = root.current;
    if (reduced || !node || typeof IntersectionObserver === "undefined") { setSeen(true); return; }
    const observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) { setSeen(true); observer.disconnect(); } }, { threshold: 0.25 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [reduced]);

  /* The empty planning state borrows the height of the last list, so switching quarters never resizes the card. */
  useLayoutEffect(() => {
    const node = panel.current;
    if (!node || typeof ResizeObserver === "undefined" || !quarter?.objectives.length) return;
    const observer = new ResizeObserver(() => setLastHeight(node.offsetHeight));
    observer.observe(node);
    return () => observer.disconnect();
  }, [quarter?.id, quarter?.objectives.length]);

  useEffect(() => {
    if (!focusAfter.current) return;
    const goal = focusAfter.current;
    focusAfter.current = null;
    if (goal === "input") valueInput.current?.focus({ preventScroll: true });
    else document.getElementById(goal)?.focus({ preventScroll: true });
  }, [target]);

  useEffect(() => {
    if (!recent) return;
    const timer = window.setTimeout(() => setRecent(null), 2600);
    return () => window.clearTimeout(timer);
  }, [recent]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => () => { saving.current?.abort(); script.current?.abort(); }, []);

  const rowId = (t: Target) => `${uid}-kr-${t.quarterId}-${t.objectiveId}-${t.keyResultId}`;

  const closeCheckIn = useCallback((returnFocus: boolean) => {
    saving.current?.abort();
    saving.current = null;
    setTarget(current => {
      if (current && returnFocus) focusAfter.current = rowId(current);
      return null;
    });
    setPhase("editing");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  const openCheckIn = useCallback((next: Target, focus: boolean) => {
    const found = findKeyResult(quarters, next);
    if (!found) return;
    saving.current?.abort();
    setExpanded(current => ({ ...current, [next.quarterId]: next.objectiveId }));
    setDraft({ value: formatGoalValue({ decimals: found.kr.decimals }, found.kr.current).replace(/,/g, ""), confidence: found.kr.confidence, note: "" });
    setPhase("editing");
    if (focus) focusAfter.current = "input";
    setTarget(next);
  }, [quarters]);

  const save = useCallback(async (at: Target, values: Draft) => {
    const found = findKeyResult(quarters, at);
    const value = parseValue(values.value);
    if (!found || value === null) return;
    saving.current?.abort();
    const controller = new AbortController();
    saving.current = controller;
    setPhase("saving");
    const checkIn: GoalCheckIn = { ...at, value, previousValue: found.kr.current, confidence: values.confidence, note: values.note.trim() };
    try {
      if (onCheckIn) await onCheckIn(checkIn, { signal: controller.signal });
      else await sleep(620, controller.signal);
    } catch {
      if (controller.signal.aborted) return;
      setPhase("error");
      setLive("No se guardó el avance. Inténtalo de nuevo.");
      return;
    }
    if (controller.signal.aborted) return;
    saving.current = null;
    const before = keyResultProgress(found.kr);
    const updatedKr: GoalKeyResult = { ...found.kr, current: value, confidence: values.confidence };
    const after = keyResultProgress(updatedKr);
    const updatedObjective: GoalObjective = { ...found.objective, keyResults: found.objective.keyResults.map(kr => kr.id === at.keyResultId ? updatedKr : kr) };
    setQuarters(current => current.map(q => q.id !== at.quarterId ? q : { ...q, objectives: q.objectives.map(o => o.id === at.objectiveId ? updatedObjective : o) }));
    setRecent({ keyResultId: at.keyResultId, delta: Math.round(after) - Math.round(before), key: Date.now() });
    setNotice(onCheckIn ? "Avance guardado" : "Avance guardado · simulado");
    setLive(`Avance guardado. ${found.kr.title}: ${formatGoalValue(found.kr, value)}, ${confidenceView[values.confidence].label.toLowerCase()}. Grupo al ${Math.round(objectiveProgress(updatedObjective))}%.${onCheckIn ? "" : " Simulado, no se envió nada."}`);
    setPhase("editing");
    setTarget(current => {
      if (current && document.activeElement && root.current?.contains(document.activeElement)) focusAfter.current = rowId(current);
      return null;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quarters, onCheckIn, uid]);

  const selectQuarter = (step: number) => {
    const next = quarters[index + step];
    if (!next) return;
    stopScript();
    closeCheckIn(false);
    setDirection(step);
    setOwnQuarter(next.id);
    onQuarterChange?.(next.id);
  };

  const toggleObjective = (objective: GoalObjective) => {
    stopScript();
    const open = expanded[quarter.id] === objective.id;
    if (target && target.objectiveId === objective.id) closeCheckIn(false);
    setExpanded(current => ({ ...current, [quarter.id]: open ? null : objective.id }));
  };

  const startWeeklyCheckIn = () => {
    stopScript();
    const objective = quarter.objectives.find(o => o.id === expanded[quarter.id]) ?? quarter.objectives[0];
    const kr = objective?.keyResults.find(k => !k.source) ?? quarter.objectives.flatMap(o => o.keyResults).find(k => !k.source);
    const owner = quarter.objectives.find(o => o.keyResults.some(k => k.id === kr?.id));
    if (owner && kr) openCheckIn({ quarterId: quarter.id, objectiveId: owner.id, keyResultId: kr.id }, true);
  };

  const stopScript = () => { script.current?.abort(); script.current = null; };

  /* One scripted check-in for the default demo. Any pointer or key input hands control back immediately. */
  const shouldPlay = (autoPlay ?? !quartersProp) && !reduced;
  const played = useRef(false);
  useEffect(() => {
    if (!seen || !shouldPlay || played.current) return;
    const demo = quarters.find(q => q.status === "active");
    const objective = demo?.objectives[0];
    const kr = objective?.keyResults.find(k => k.confidence === "at-risk") ?? objective?.keyResults[0];
    if (!demo || !objective || !kr || selectedId !== demo.id) return;
    played.current = true;
    const controller = new AbortController();
    script.current = controller;
    const at: Target = { quarterId: demo.id, objectiveId: objective.id, keyResultId: kr.id };
    const nextValue = kr.decimals ? (kr.current + (kr.target - kr.current) * 0.64).toFixed(kr.decimals) : String(Math.round(kr.current + (kr.target - kr.current) * 0.64));
    const note = "Fewer declines";
    const run = async () => {
      const signal = controller.signal;
      await sleep(1100, signal);
      openCheckIn(at, false);
      await sleep(520, signal);
      setDraft(current => ({ ...current, value: "" }));
      for (let i = 1; i <= nextValue.length; i += 1) {
        await sleep(80, signal);
        setDraft(current => ({ ...current, value: nextValue.slice(0, i) }));
      }
      await sleep(320, signal);
      setDraft(current => ({ ...current, confidence: "on-track" }));
      await sleep(360, signal);
      const words = note.split(" ");
      for (let i = 0; i < words.length; i += 4) {
        await sleep(36, signal);
        setDraft(current => ({ ...current, note: words.slice(0, i + 4).join(" ") }));
      }
      await sleep(560, signal);
      script.current = null;
      await save(at, { value: nextValue, confidence: "on-track", note });
    };
    run().catch(() => undefined);
  }, [seen, shouldPlay, quarters, selectedId, openCheckIn, save]);

  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const takeOver = () => stopScript();
    node.addEventListener("pointerdown", takeOver);
    node.addEventListener("keydown", takeOver);
    return () => { node.removeEventListener("pointerdown", takeOver); node.removeEventListener("keydown", takeOver); };
  }, []);

  if (!quarter) return null;
  const overall = Math.round(quarterProgress(quarter));
  const active = seen;
  const footText = notice ?? quarter.footnote ?? "";

  return <div ref={root} className={[styles.root, className].filter(Boolean).join(" ")}>
    <header className={styles.head}>
      <div className={styles.headText}>
        <h3 className={styles.title}>{title}</h3>
        <p className={styles.meta}>
          <Swap id={quarter.id} reduced={reduced}>
            {quarter.meta ?? quarter.label}
            {quarter.objectives.length > 0 && <><Dot /><Tween value={overall} active={active} reduced={reduced} /> en total</>}
          </Swap>
        </p>
      </div>
      <div className={styles.stepper} role="group" aria-label="Periodo">
        <Button variant="ghost" size="sm" type="button" className={styles.iconButton} onClick={() => selectQuarter(-1)} disabled={index === 0} aria-label={quarters[index - 1] ? `Periodo anterior, ${quarters[index - 1].label}` : "Periodo anterior"}><Icon icon={ArrowLeft01Icon} /></Button>
        <span className={styles.quarterLabel} aria-live="polite"><Swap id={quarter.id} reduced={reduced}>{quarter.label}</Swap></span>
        <Button variant="ghost" size="sm" type="button" className={styles.iconButton} onClick={() => selectQuarter(1)} disabled={index === quarters.length - 1} aria-label={quarters[index + 1] ? `Periodo siguiente, ${quarters[index + 1].label}` : "Periodo siguiente"}><Icon icon={ArrowRight01Icon} /></Button>
      </div>
    </header>

    <div className={styles.panels}>
      <AnimatePresence mode="popLayout" initial={false} custom={direction}>
        <motion.div key={quarter.id} ref={panel} className={styles.panel} custom={direction}
          variants={{ enter: (d: number) => ({ opacity: 0, x: reduced ? 0 : d * 8 }), center: { opacity: 1, x: 0 }, exit: (d: number) => ({ opacity: 0, x: reduced ? 0 : d * -8 }) }}
          initial="enter" animate="center" exit="exit"
          transition={{ opacity: { duration: motionTokens.duration.fast, ease }, x: spring }}>
          {quarter.objectives.length === 0 ? <div className={styles.empty} style={{ minHeight: lastHeight }}>
            <p className={styles.emptyTitle}>Sin metas para {quarter.label}</p>
            <p className={styles.emptyText}>{quarter.footnote ? `${quarter.footnote}.` : "Crea una meta arriba para empezar."}</p>
          </div> : <ul className={styles.objectives}>
            {quarter.objectives.map(objective => <ObjectiveItem key={objective.id} uid={uid} quarter={quarter} objective={objective}
              open={expanded[quarter.id] === objective.id} target={target?.quarterId === quarter.id && target.objectiveId === objective.id ? target : null}
              draft={draft} phase={phase} recent={recent} active={active} reduced={reduced} inputRef={valueInput}
              onToggle={() => toggleObjective(objective)}
              onOpenKr={kr => { stopScript(); openCheckIn({ quarterId: quarter.id, objectiveId: objective.id, keyResultId: kr.id }, true); }}
              onDraft={patch => { stopScript(); setDraft(current => ({ ...current, ...patch })); if (phase === "error") setPhase("editing"); }}
              onCancel={() => { stopScript(); closeCheckIn(true); }}
              onSubmit={() => { stopScript(); if (target) void save(target, draft); }}
              rowId={rowId} />)}
          </ul>}
        </motion.div>
      </AnimatePresence>
    </div>

    <footer className={styles.foot}>
      <span className={styles.footText}><Swap id={footText} reduced={reduced}>{notice && <Icon icon={Tick02Icon} size={14} className={styles.footIcon} />}{footText}</Swap></span>
      {quarter.status === "active" && quarter.objectives.length > 0 && <Button size="sm" variant="secondary" onClick={startWeeklyCheckIn} disabled={!!target || !quarter.objectives.some(o => o.keyResults.some(kr => !kr.source))}>Anotar avance</Button>}
    </footer>
    <p className={styles.srOnly} aria-live="polite">{live}</p>
  </div>;
}

interface ObjectiveItemProps {
  uid: string;
  quarter: GoalQuarter;
  objective: GoalObjective;
  open: boolean;
  target: Target | null;
  draft: Draft;
  phase: Phase;
  recent: Recent | null;
  active: boolean;
  reduced: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  onToggle: () => void;
  onOpenKr: (kr: GoalKeyResult) => void;
  onDraft: (patch: Partial<Draft>) => void;
  onCancel: () => void;
  onSubmit: () => void;
  rowId: (target: Target) => string;
}

function ObjectiveItem({ uid, quarter, objective, open, target, draft, phase, recent, active, reduced, inputRef, onToggle, onOpenKr, onDraft, onCancel, onSubmit, rowId }: ObjectiveItemProps) {
  const progress = objectiveProgress(objective);
  const confidence = objectiveConfidence(objective);
  const mv = useTweened(progress, active, reduced);
  const bodyId = `${uid}-body-${quarter.id}-${objective.id}`;
  const checking = !!target;
  const formKr = objective.keyResults.find(kr => kr.id === target?.keyResultId) ?? objective.keyResults[0];
  const editable = quarter.status === "active";

  return <li className={styles.objective}>
    <button type="button" className={styles.objectiveRow} aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
      <Icon icon={ArrowRight01Icon} className={styles.chevron} />
      <span className={styles.lines}>
        <span className={styles.objectiveTitle}>{objective.title}</span>
        <Percent mv={mv} />
        <span className={styles.rowMeta}>
          <span className={styles.owner}><Avatar name={objective.owner.name} src={objective.owner.avatar ?? v2Avatar(objective.owner.name)} size="sm" className={styles.ownerAvatar} /><span className={styles.ownerName}>{objective.owner.name}</span></span>
          <Dot />
          <Confidence value={confidence} reduced={reduced} />
        </span>
        <Meter mv={mv} confidence={confidence} />
      </span>
    </button>
    <motion.div id={bodyId} className={styles.body} initial={false} animate={{ height: open ? "auto" : 0 }} transition={reduced ? { duration: 0 } : spring} inert={!open || undefined}>
      <div className={styles.bodyInner}>
        <motion.ul className={styles.keyResults} initial={false} animate={{ opacity: checking ? 0 : 1 }} transition={{ duration: checking ? 0.1 : 0.16, ease }} inert={checking || undefined} aria-hidden={checking || undefined}>
          {objective.keyResults.map(kr => {
            const t = { quarterId: quarter.id, objectiveId: objective.id, keyResultId: kr.id };
            return <KeyResultRow key={kr.id} id={rowId(t)} kr={kr} editable={editable} recent={recent?.keyResultId === kr.id ? recent : null} active={active} reduced={reduced} onOpen={() => onOpenKr(kr)} />;
          })}
        </motion.ul>
        {formKr && <CheckInForm kr={formKr} visible={checking} draft={draft} phase={phase} reduced={reduced} inputRef={checking ? inputRef : undefined} onDraft={onDraft} onCancel={onCancel} onSubmit={onSubmit} />}
      </div>
    </motion.div>
  </li>;
}

function KeyResultRow({ id, kr, editable, recent, active, reduced, onOpen }: { id: string; kr: GoalKeyResult; editable: boolean; recent: Recent | null; active: boolean; reduced: boolean; onOpen: () => void }) {
  const progress = keyResultProgress(kr);
  const mv = useTweened(progress, active, reduced);
  const valueText = `${formatGoalValue(kr, kr.current)} / ${formatGoalValue(kr, kr.target)}`;
  const content = <span className={styles.lines}>
    <span className={styles.krTitle}>{kr.title}</span>
    <span className={styles.percentCell}>
      <AnimatePresence>{recent && recent.delta !== 0 && <motion.span key={recent.key} className={styles.delta} data-negative={recent.delta < 0 || undefined}
        initial={{ opacity: 0, y: reduced ? 0 : 2 }} animate={{ opacity: 1, y: 0, transition: { duration: motionTokens.duration.fast, ease } }} exit={{ opacity: 0, transition: { duration: 0.18 } }}>
        {recent.delta > 0 ? "+" : "−"}{Math.abs(recent.delta)}
      </motion.span>}</AnimatePresence>
      <Percent mv={mv} />
    </span>
    <span className={styles.rowMeta}>
      <Confidence value={kr.confidence} reduced={reduced} />
      <Dot />
      <span className={styles.value}>
        <Swap id={valueText} reduced={reduced}>{valueText}</Swap>
        {kr.source && <span className={styles.source} title={`Se actualiza solo desde ${kr.source.name}`}>{kr.source.icon}<span className={styles.srOnly}>Se actualiza solo desde {kr.source.name}</span></span>}
      </span>
    </span>
    <Meter mv={mv} confidence={kr.confidence} />
  </span>;
  return <li>
    {editable && !kr.source ? <button type="button" id={id} className={styles.krRow} onClick={onOpen} aria-label={`Anotar avance en ${kr.title}. ${formatGoalValue(kr, kr.current)} de ${formatGoalValue(kr, kr.target)}, ${Math.round(progress)}%, ${confidenceView[kr.confidence].label}.`}>{content}</button>
      : <div id={id} className={styles.krRow} data-static="">{content}</div>}
  </li>;
}

interface CheckInFormProps {
  kr: GoalKeyResult;
  visible: boolean;
  draft: Draft;
  phase: Phase;
  reduced: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
  onDraft: (patch: Partial<Draft>) => void;
  onCancel: () => void;
  onSubmit: () => void;
}

function CheckInForm({ kr, visible, draft, phase, reduced, inputRef, onDraft, onCancel, onSubmit }: CheckInFormProps) {
  const id = useId();
  const parsed = parseValue(draft.value);
  const before = keyResultProgress(kr);
  const after = parsed === null ? before : keyResultProgress({ ...kr, current: parsed });
  const busy = phase === "saving";
  const submit = (event: FormEvent) => { event.preventDefault(); if (parsed !== null && !busy) onSubmit(); };
  const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); onCancel(); } };

  return <motion.form className={styles.checkIn} onSubmit={submit} onKeyDown={onKeyDown} aria-label={`Anotar avance en ${kr.title}`}
    initial={false} animate={{ opacity: visible ? 1 : 0, y: visible || reduced ? 0 : 2 }} transition={{ duration: reduced ? 0 : motionTokens.duration.fast, ease }}
    inert={!visible || undefined} aria-hidden={!visible || undefined} data-visible={visible || undefined}>
    <div className={styles.checkInHead}>
      <span className={styles.krTitle}>{kr.title}</span>
      <span className={styles.checkInMeta}>Meta {formatGoalValue(kr, kr.target)}</span>
    </div>
    <div className={styles.controls}>
      <label className={styles.valueField} data-invalid={(draft.value !== "" && parsed === null) || undefined}>
        <span className={styles.srOnly}>Nuevo valor</span>
        {kr.prefix && <span className={styles.affix} aria-hidden>{kr.prefix}</span>}
        <input ref={inputRef} id={`${id}-value`} className={styles.valueInput} inputMode="decimal" autoComplete="off" value={draft.value} disabled={busy}
          onChange={event => onDraft({ value: event.target.value })} onFocus={event => event.currentTarget.select()} />
        {kr.unit && <span className={styles.affix} aria-hidden>{kr.unit.trim()}</span>}
      </label>
      <SegmentedControl label="Cómo va" options={confidenceOptions} value={draft.confidence} onValueChange={value => onDraft({ confidence: value as GoalConfidence })} className={styles.confidencePicker} />
    </div>
    <label className={styles.noteField}>
      <span className={styles.srOnly}>Nota</span>
      <input className={styles.noteInput} placeholder="¿Qué cambió?" autoComplete="off" value={draft.note} disabled={busy} maxLength={240} onChange={event => onDraft({ note: event.target.value })} />
    </label>
    <div className={styles.actions}>
      <span className={styles.projection} data-error={phase === "error" || undefined}>
        <Swap id={phase === "error" ? "error" : parsed === null ? "invalid" : "ok"} reduced={reduced}>
          {phase === "error" ? <><Icon icon={AlertCircleIcon} size={14} />No se guardó. Inténtalo de nuevo.</>
            : parsed === null ? "Escribe un número"
              : <><span className={styles.number}>{Math.round(before)}%</span><Icon icon={ArrowRight02Icon} size={14} className={styles.arrow} /><FastNumber value={Math.round(after)} reduced={reduced} /></>}
        </Swap>
      </span>
      <Button type="button" size="sm" variant="ghost" onClick={onCancel}>Cancelar</Button>
      <Button type="submit" size="sm" variant="primary" loading={busy} disabled={parsed === null}>{phase === "error" ? "Reintentar" : "Guardar avance"}</Button>
    </div>
  </motion.form>;
}

/* Parts */

function useTweened(value: number, active: boolean, reduced: boolean) {
  const mv = useMotionValue(active ? value : 0);
  useEffect(() => {
    if (!active) return;
    if (reduced) { mv.set(value); return; }
    const controls = animate(mv, value, fill);
    return () => controls.stop();
  }, [value, active, reduced, mv]);
  return mv;
}

function Percent({ mv }: { mv: MotionValue<number> }) {
  const text = useTransform(mv, v => `${Math.round(v)}%`);
  return <motion.span className={styles.percent}>{text}</motion.span>;
}

function Meter({ mv, confidence }: { mv: MotionValue<number>; confidence: GoalConfidence }) {
  const clip = useTransform(mv, v => `inset(0 ${100 - Math.min(100, Math.max(0, v))}% 0 0 round 999px)`);
  return <span className={styles.meter} data-confidence={confidence} aria-hidden><motion.span className={styles.meterFill} style={{ clipPath: clip }} /></span>;
}

function Tween({ value, active, reduced }: { value: number; active: boolean; reduced: boolean }) {
  const mv = useTweened(value, active, reduced);
  const text = useTransform(mv, v => `${Math.round(v)}%`);
  return <motion.span className={styles.number}>{text}</motion.span>;
}

function FastNumber({ value, reduced }: { value: number; reduced: boolean }) {
  const mv = useMotionValue(value);
  useEffect(() => {
    if (reduced) { mv.set(value); return; }
    const controls = animate(mv, value, { duration: motionTokens.duration.standard, ease });
    return () => controls.stop();
  }, [value, reduced, mv]);
  const text = useTransform(mv, v => `${Math.round(v)}%`);
  return <motion.span className={styles.number}>{text}</motion.span>;
}

function Confidence({ value, reduced }: { value: GoalConfidence; reduced: boolean }) {
  const { label, glyph } = confidenceView[value];
  return <span className={styles.confidence + " v2-badge"} data-tone={value === "on-track" ? "green" : value === "at-risk" ? "amber" : "red"} data-confidence={value}>
    {(Object.keys(confidenceView) as GoalConfidence[]).map(key => <span key={key} className={styles.sizer} aria-hidden><Icon icon={Tick02Icon} size={14} />{confidenceView[key].label}</span>)}
    <AnimatePresence initial={false}>
      <motion.span key={value} className={styles.confidenceShown} initial={{ opacity: 0, y: reduced ? 0 : 2 }} animate={{ opacity: 1, y: 0, transition: { duration: motionTokens.duration.fast, ease } }} exit={{ opacity: 0, transition: { duration: motionTokens.duration.instant } }}>
        <Icon icon={glyph} size={14} className={styles.confidenceIcon} />{label}
      </motion.span>
    </AnimatePresence>
  </span>;
}

function Swap({ id, reduced, children }: { id: string; reduced: boolean; children: ReactNode }) {
  return <span className={styles.swap}>
    <AnimatePresence initial={false}>
      <motion.span key={id} className={styles.swapItem} initial={{ opacity: 0, y: reduced ? 0 : 2 }} animate={{ opacity: 1, y: 0, transition: { duration: motionTokens.duration.fast, ease } }} exit={{ opacity: 0, transition: { duration: motionTokens.duration.instant } }}>{children}</motion.span>
    </AnimatePresence>
  </span>;
}

function Dot() {
  return <span className={styles.dot} aria-hidden>·</span>;
}

export default GoalTracker;
