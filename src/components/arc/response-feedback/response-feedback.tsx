"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent, MouseEvent, ReactNode, RefObject } from "react";
import { AnimatePresence, animate, motion, useReducedMotion } from "motion/react";
import type { AnimationPlaybackControls, Transition } from "motion/react";
import { AlertCircleIcon, RotateCcwIcon, ThumbsDownIcon, ThumbsUpIcon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { Icon as Glyph } from "../lib/icons";
import { Button } from "../button/button";
import { CopyButton } from "../copy-button/copy-button";
import { Tooltip } from "../tooltip/tooltip";
import { motionTokensV2 as motionTokens } from "../lib/motion-tokens";
import { ClaudeMark } from "./response-feedback-marks";
import styles from "./response-feedback.module.css";

export type FeedbackRating = "up" | "down";

/** What `onFeedback` receives. `stage: "rating"` fires on every thumb press; `stage: "details"` when reasons or a note are submitted. */
export interface FeedbackEvent {
  stage: "rating" | "details";
  /** The rating after this change. `null` means the person cleared it. */
  rating: FeedbackRating | null;
  /** Chip labels the person picked, in the order they are shown. */
  reasons: string[];
  /** The trimmed note, or an empty string. */
  comment: string;
  messageId?: string;
}

/** Persist feedback. Reject to show the inline error and Try again; the signal aborts when the panel closes or the rating changes. */
export type FeedbackHandler = (event: FeedbackEvent, context: { signal: AbortSignal }) => void | Promise<void>;

export interface FeedbackActionsProps {
  /** Passed back on every event so you can attach feedback to a message. */
  messageId?: string;
  /** Controlled rating. Leave undefined to let the control own it. */
  rating?: FeedbackRating | null;
  defaultRating?: FeedbackRating | null;
  onRatingChange?: (rating: FeedbackRating | null) => void;
  /** Without it, sends are simulated and the thank-you note says so. */
  onFeedback?: FeedbackHandler;
  /** Reasons offered after a thumbs down. */
  negativeReasons?: string[];
  /** Chips offered after a thumbs up. Pass `[]` to skip the follow-up. */
  positiveReasons?: string[];
  /** Show the optional note field after a thumbs down. */
  allowComment?: boolean;
  commentPlaceholder?: string;
  commentMaxLength?: number;
  /** Quiet line next to Submit, for what gets shared. Hidden below 400px. */
  privacyNote?: ReactNode;
  /** Second line of the thank-you state. */
  thanksMessage?: ReactNode;
  /** How long the thank-you state holds before the panel folds away, in ms. */
  thanksDuration?: number;
  /** Actions before the thumbs, such as copy or regenerate. */
  leading?: ReactNode;
  /** Content pinned to the end of the row, such as a timestamp. */
  trailing?: ReactNode;
  disabled?: boolean;
  className?: string;
}

type Phase = "idle" | "sending" | "error" | "thanks";

export const defaultNegativeReasons = ["Incorrecta", "No ayudó", "Muy larga", "Otra cosa"];
export const defaultPositiveReasons = ["Correcta", "Clara", "Buenos ejemplos", "Me ahorró tiempo"];

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");
const SIMULATED_DELAY = 700;
/** Height follows the smooth spring: the panel and its content changes glide rather than snap. */
const HEIGHT = { ...motionTokens.spring.smooth } as const;
const BLUR = `blur(${motionTokens.blur.subtle}px)`;
const EASE = [...motionTokens.ease.standard] as [number, number, number, number];

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(resolve, ms);
    signal.addEventListener("abort", () => { window.clearTimeout(timer); reject(new DOMException("Aborted", "AbortError")); }, { once: true });
  });
}

/**
 * Springs a wrapper to the height of its content whenever the content changes (the form folding into the thank-you
 * line, chips wrapping), so the page below glides instead of jumping. A width change cuts straight to the new height.
 */
function useAutoHeight(reduced: boolean) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = outer.current, content = inner.current;
    if (!box || !content || typeof ResizeObserver === "undefined") return;
    let height = content.offsetHeight, width = content.offsetWidth;
    let controls: AnimationPlaybackControls | undefined;
    const release = () => { box.style.height = ""; controls = undefined; };
    const observer = new ResizeObserver(() => {
      const nextHeight = content.offsetHeight, nextWidth = content.offsetWidth;
      const resized = nextWidth !== width;
      width = nextWidth;
      if (nextHeight === height) return;
      const from = controls ? box.getBoundingClientRect().height : height;
      height = nextHeight;
      controls?.stop();
      if (reduced || resized) { release(); return; }
      controls = animate(box, { height: [from, nextHeight] }, { ...HEIGHT, onComplete: release });
    });
    observer.observe(content);
    return () => { observer.disconnect(); controls?.stop(); };
  }, [reduced]);
  return { outer, inner };
}

/** The success tick draws itself once, quick to start and easing into place. */
function DrawnCheck({ reduced }: { reduced: boolean }) {
  return <svg width={16} height={16} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <motion.path d="M3.25 8.5 6.5 11.75 12.75 4.75" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: motionTokens.duration.standard, ease: EASE, delay: .06 }} />
  </svg>;
}

interface ThumbProps {
  kind: FeedbackRating;
  active: boolean;
  expanded?: boolean;
  controls?: string;
  disabled: boolean;
  buttonRef: RefObject<HTMLButtonElement | null>;
  onPress: (event: MouseEvent<HTMLButtonElement>) => void;
}

/** Outline and filled icons share one cell; the fill fades in, so the press reads instantly with nothing moving. */
function Thumb({ kind, active, expanded, controls, disabled, buttonRef, onPress }: ThumbProps) {
  const thumb = kind === "up" ? ThumbsUpIcon : ThumbsDownIcon;
  const label = kind === "up" ? "Buena respuesta" : "Mala respuesta";
  return <Tooltip content={label}>
    <Button variant="ghost" size="sm" ref={buttonRef} type="button" className={styles.iconButton} data-active={active || undefined} aria-pressed={active} aria-label={label}
      aria-expanded={expanded} aria-controls={expanded ? controls : undefined} disabled={disabled} onClick={onPress}>
      <span className={styles.thumb} aria-hidden="true">
        <Glyph icon={thumb} className={styles.thumbOutline} />
        <Glyph icon={thumb} className={styles.thumbFill} />
      </span>
    </Button>
  </Tooltip>;
}

/** Text that swaps with a single crossfade in a cell that never changes height. */
function Swap({ id, children, className, reduced }: { id: string; children: ReactNode; className?: string; reduced: boolean }) {
  return <div className={cx(styles.swap, className)}>
    <AnimatePresence initial={false} mode="popLayout">
      <motion.div key={id} className={styles.swapItem} initial={reduced ? { opacity: 0 } : { opacity: 0, filter: BLUR }} animate={{ opacity: 1, filter: "blur(0px)" }}
        exit={{ opacity: 0, transition: { duration: reduced ? 0 : motionTokens.duration.instant } }} transition={{ duration: reduced ? 0 : motionTokens.duration.fast, ease: EASE }}>{children}</motion.div>
    </AnimatePresence>
  </div>;
}

/**
 * Thumbs up and down for an AI reply. Thumbs down opens an inline panel with reason chips and an optional note; thumbs
 * up fills and offers a light "What was good?" row. Submitting shows a thank-you line that folds back into the row.
 */
export function FeedbackActions({
  messageId,
  rating: ratingProp,
  defaultRating = null,
  onRatingChange,
  onFeedback,
  negativeReasons = defaultNegativeReasons,
  positiveReasons = defaultPositiveReasons,
  allowComment = true,
  commentPlaceholder = "Añade detalles (opcional)",
  commentMaxLength = 1000,
  privacyNote = null,
  thanksMessage,
  thanksDuration = 1600,
  leading,
  trailing,
  disabled = false,
  className,
}: FeedbackActionsProps) {
  const reduced = useReducedMotion() ?? false;
  const id = useId();
  const panelId = `${id}-panel`, headingId = `${id}-heading`;
  const [ratingState, setRatingState] = useState<FeedbackRating | null>(defaultRating);
  const rating = ratingProp !== undefined ? ratingProp : ratingState;
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<FeedbackRating>("down");
  const [phase, setPhase] = useState<Phase>("idle");
  const [reasons, setReasons] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const upRef = useRef<HTMLButtonElement>(null);
  const downRef = useRef<HTMLButtonElement>(null);
  const firstChipRef = useRef<HTMLButtonElement>(null);
  const commentRef = useRef<HTMLTextAreaElement>(null);
  const thanksRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const ratingCall = useRef<AbortController | null>(null);
  const detailsCall = useRef<AbortController | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const focusOnOpen = useRef(false);
  const focusThanks = useRef(false);
  const { outer, inner } = useAutoHeight(reduced);

  const simulated = !onFeedback;
  const thanksNote = thanksMessage ?? (simulated ? "Simulado, no se envió nada." : "Ayuda a mejorar las próximas respuestas.");
  const offered = kind === "down" ? negativeReasons : positiveReasons;

  useEffect(() => () => { ratingCall.current?.abort(); detailsCall.current?.abort(); window.clearTimeout(timer.current); }, []);

  useEffect(() => {
    if (open && focusOnOpen.current) { focusOnOpen.current = false; (firstChipRef.current ?? commentRef.current)?.focus({ preventScroll: true }); }
  }, [open, kind]);

  useEffect(() => {
    if (phase === "thanks" && focusThanks.current) { focusThanks.current = false; thanksRef.current?.focus({ preventScroll: true }); }
  }, [phase]);

  const thumbRef = (which: FeedbackRating) => which === "up" ? upRef : downRef;

  const commitRating = (next: FeedbackRating | null) => {
    const previous = rating;
    setRatingState(next);
    onRatingChange?.(next);
    ratingCall.current?.abort();
    if (!onFeedback) return;
    const call = new AbortController();
    ratingCall.current = call;
    Promise.resolve()
      .then(() => onFeedback({ stage: "rating", rating: next, reasons: [], comment: "", messageId }, { signal: call.signal }))
      .catch(() => {
        if (call.signal.aborted) return;
        setRatingState(previous);
        onRatingChange?.(previous);
        setAnnouncement("No se guardó tu valoración. Inténtalo de nuevo.");
      });
  };

  const close = (returnFocus: boolean) => {
    detailsCall.current?.abort();
    window.clearTimeout(timer.current);
    setOpen(false);
    if (returnFocus) thumbRef(kind).current?.focus({ preventScroll: true });
  };

  const press = (which: FeedbackRating, event: MouseEvent<HTMLButtonElement>) => {
    detailsCall.current?.abort();
    window.clearTimeout(timer.current);
    if (rating === which) {
      commitRating(null);
      setOpen(false);
      setAnnouncement(simulated ? "Valoración quitada. Simulado." : "Valoración quitada.");
      return;
    }
    commitRating(which);
    const follow = which === "down" ? negativeReasons.length > 0 || allowComment : positiveReasons.length > 0;
    setKind(which);
    setReasons([]);
    setComment("");
    setPhase("idle");
    setOpen(follow);
    // Keyboard presses move focus into the reasons; a pointer press leaves focus on the thumb.
    focusOnOpen.current = follow && which === "down" && event.detail === 0;
    const label = which === "up" ? "Marcada como buena respuesta." : "Marcada como mala respuesta.";
    setAnnouncement(`${label}${follow ? which === "down" ? " Tell us what went wrong." : " Tell us what was good, or skip." : ""}${simulated ? " Simulated, nothing was sent." : ""}`);
  };

  const toggleReason = (reason: string) => {
    if (phase === "sending") return;
    if (phase === "error") setPhase("idle");
    setReasons(current => current.includes(reason) ? current.filter(item => item !== reason) : offered.filter(item => item === reason || current.includes(item)));
  };

  const canSubmit = reasons.length > 0 || comment.trim().length > 0;

  const submit = (viaKeyboard: boolean) => {
    if (phase === "sending" || !canSubmit) return;
    window.clearTimeout(timer.current);
    detailsCall.current?.abort();
    const call = new AbortController();
    detailsCall.current = call;
    const event: FeedbackEvent = { stage: "details", rating: kind, reasons, comment: comment.trim(), messageId };
    setPhase("sending");
    setAnnouncement("Enviando valoración.");
    const run = onFeedback ? Promise.resolve().then(() => onFeedback(event, { signal: call.signal })) : wait(SIMULATED_DELAY, call.signal);
    run.then(() => {
      if (call.signal.aborted) return;
      focusThanks.current = viaKeyboard || !!panelRef.current?.contains(document.activeElement);
      setPhase("thanks");
      setAnnouncement(`Thanks for the feedback. ${typeof thanksNote === "string" ? thanksNote : ""}`.trim());
      timer.current = window.setTimeout(() => {
        const active = document.activeElement;
        const focused = !!panelRef.current?.contains(active);
        setOpen(false);
        // Like Cancel: keyboard sends return focus to the thumb; a pointer send just lets go, so no tooltip pops up on fold.
        if (focused && viaKeyboard) thumbRef(kind).current?.focus({ preventScroll: true });
        else if (focused && active instanceof HTMLElement) active.blur();
      }, thanksDuration);
    }, () => {
      if (call.signal.aborted) return;
      setPhase("error");
      setAnnouncement("No se envió tu valoración. Inténtalo de nuevo.");
    });
  };

  const onPanelKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") { event.stopPropagation(); close(true); }
  };

  const chips = offered.length ? <div className={styles.chips} role="group" aria-label={kind === "down" ? "Motivos" : "Qué estuvo bien"}>
    {offered.map((reason, index) => <button key={reason} ref={index === 0 ? firstChipRef : undefined} type="button" className={styles.chip}
      aria-pressed={reasons.includes(reason)} disabled={phase === "sending"}
      onClick={event => {
        const picking = !reasons.includes(reason);
        toggleReason(reason);
        if (picking && (reason === "Other" || reason === "Otra cosa") && event.detail > 0) commentRef.current?.focus({ preventScroll: true });
      }}>{reason}</button>)}
  </div> : null;

  const errorLine = <span className={styles.error}><Glyph icon={AlertCircleIcon} size={14} /><span className={styles.errorText}>No se envió</span></span>;

  const negative = <div className={styles.form} role="group" aria-labelledby={headingId}>
    <div className={styles.head}>
      <span id={headingId} className={styles.heading}>¿Qué falló?</span>
      <Button variant="ghost" size="sm" type="button" className={styles.close} aria-label="Cerrar" onClick={event => close(event.detail === 0)}><Glyph icon={Cancel01Icon} /></Button>
    </div>
    {chips}
    {allowComment ? <textarea ref={commentRef} className={styles.comment} value={comment} maxLength={commentMaxLength} rows={2}
      aria-label="Detalles" placeholder={reasons.includes("Otra cosa") ? "Cuéntame qué falló" : commentPlaceholder}
      onChange={event => { setComment(event.target.value); if (phase === "error") setPhase("idle"); }}
      onKeyDown={event => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); submit(true); } }} /> : null}
    <div className={styles.footer}>
      <Swap id={phase === "error" ? "error" : "note"} reduced={reduced} className={phase === "error" ? undefined : styles.noteCell}>
        {phase === "error" ? errorLine : <span className={styles.note}>{privacyNote}</span>}
      </Swap>
      <div className={styles.footActions}>
        <Button variant="ghost" size="sm" className={cx(styles.action, styles.cancel)} onClick={event => close(event.detail === 0)}>Cancelar</Button>
        <Button variant="primary" size="sm" className={styles.action} loading={phase === "sending"} disabled={!canSubmit && phase !== "sending"}
          onClick={event => submit(event.detail === 0)}>{phase === "error" ? "Reintentar" : "Enviar"}</Button>
      </div>
    </div>
  </div>;

  const positive = <div className={styles.form} role="group" aria-label="¿Qué estuvo bien?">
    <div className={styles.head}>
      <Swap id={phase === "error" ? "error" : "label"} reduced={reduced}>
        {phase === "error" ? errorLine : <span className={styles.heading} aria-hidden="true">¿Qué estuvo bien?</span>}
      </Swap>
      <Button variant={reasons.length ? "primary" : "ghost"} size="sm" className={cx(styles.action, styles.headAction)} loading={phase === "sending"}
        onClick={event => reasons.length ? submit(event.detail === 0) : close(event.detail === 0)}>{phase === "error" ? "Reintentar" : reasons.length ? "Enviar" : "Omitir"}</Button>
    </div>
    {chips}
  </div>;

  const thanks = <div ref={thanksRef} className={styles.thanks} tabIndex={-1}>
    <span className={styles.thanksIcon}><DrawnCheck reduced={reduced} /></span>
    <span className={styles.thanksTitle}>Gracias por la valoración</span>
    <span className={styles.muted}>{thanksNote}</span>
  </div>;

  const contentKey = phase === "thanks" ? "thanks" : kind;

  return <div className={cx(styles.feedback, className)} data-rating={rating ?? undefined}>
    <div className={styles.row}>
      <div className={styles.actions}>
        {leading}
        <Thumb kind="up" active={rating === "up"} expanded={open && kind === "up"} controls={panelId} disabled={disabled} buttonRef={upRef} onPress={event => press("up", event)} />
        <Thumb kind="down" active={rating === "down"} expanded={open && kind === "down"} controls={panelId} disabled={disabled} buttonRef={downRef} onPress={event => press("down", event)} />
      </div>
      {trailing ? <div className={styles.trailing}>{trailing}</div> : null}
    </div>
    <AnimatePresence initial={false}>
      {open ? <motion.div key="panel" id={panelId} ref={panelRef} className={styles.panelClip} onKeyDown={onPanelKey}
        initial={{ height: reduced ? "auto" : 0, opacity: 0 }}
        // Opening, the height leads and the panel fades in behind it; closing, it fades first and the height follows.
        animate={{ height: "auto", opacity: 1, transition: reduced ? { duration: motionTokens.duration.instant } : { height: HEIGHT, opacity: { duration: motionTokens.duration.standard, ease: EASE, delay: .05 } } }}
        exit={{ height: reduced ? "auto" : 0, opacity: 0, transition: reduced ? { duration: motionTokens.duration.instant } as Transition : { height: { ...HEIGHT, delay: .03 }, opacity: { duration: motionTokens.duration.exit, ease: EASE } } }}>
        <div className={styles.panelPad}>
          <div ref={outer} className={styles.panel}>
            <div ref={inner} className={styles.panelInner}>
              <AnimatePresence initial={false} mode="popLayout">
                <motion.div key={contentKey} className={styles.panelContent} initial={reduced ? { opacity: 0 } : { opacity: 0, filter: BLUR }} animate={{ opacity: 1, filter: "blur(0px)" }}
                  exit={{ opacity: 0, filter: reduced ? "blur(0px)" : BLUR, transition: { duration: reduced ? 0 : motionTokens.duration.instant } }} transition={{ duration: reduced ? 0 : motionTokens.duration.standard, ease: EASE, delay: reduced ? 0 : .04 }}>
                  {phase === "thanks" ? thanks : kind === "down" ? negative : positive}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </motion.div> : null}
    </AnimatePresence>
    <span className={styles.srOnly} role="status" aria-live="polite">{announcement}</span>
  </div>;
}

export interface ResponseFeedbackModel {
  name: string;
  /** A 16px mark. Defaults to the Claude mark. */
  mark?: ReactNode;
}

export interface ResponseFeedbackProps extends Omit<FeedbackActionsProps, "leading"> {
  /** The model that wrote the reply. */
  model?: ResponseFeedbackModel;
  /** The person's message shown above the reply. Pass `null` to hide it. */
  prompt?: ReactNode | null;
  /** The reply body. Defaults to a sample Postgres answer. */
  children?: ReactNode;
  /** Plain text for the copy action. Pass `null` to hide it. Defaults to the sample reply when no children are given. */
  copyText?: string | null;
  /** Shows a regenerate action in the row. */
  onRegenerate?: () => void;
}

const samplePrompt = "Why is my orders query slower with the new index?";
const sampleCopy = "The index sorts orders by date before filtering for payment. Try indexing both status and created_at so the database can filter and sort in one pass.";

/**
 * An AI reply with its action row: copy, optional regenerate, and the thumbs feedback control. With no props it renders
 * a sample Claude Sonnet 5.5 answer whose feedback runs a local simulation.
 */
export function ResponseFeedback({ model = { name: "Claude Sonnet 5.5" }, prompt, children, copyText, onRegenerate, className, ...feedback }: ResponseFeedbackProps) {
  const copyValue = copyText === undefined ? children === undefined ? sampleCopy : undefined : copyText ?? undefined;
  const leading = <>
    {copyValue ? <CopyButton value={copyValue} label="Copiar respuesta" iconOnly variant="plain" className={styles.copy} /> : null}
    {onRegenerate ? <Tooltip content="Regenerar">
      <Button variant="ghost" size="sm" type="button" className={styles.iconButton} aria-label="Regenerar respuesta" onClick={onRegenerate} disabled={feedback.disabled}><Glyph icon={RotateCcwIcon} /></Button>
    </Tooltip> : null}
  </>;
  return <article className={cx(styles.card, className)} aria-label={`Reply from ${model.name}`}>
    {prompt !== null ? <div className={styles.prompt}><p className={styles.bubble}>{prompt ?? samplePrompt}</p></div> : null}
    <div className={styles.reply}>
      <div className={styles.author}>
        <span className={styles.mark} aria-hidden="true">{model.mark ?? <ClaudeMark width={16} height={16} />}</span>
        <span className={styles.modelName}>{model.name}</span>
      </div>
      <div className={styles.body}>{children ?? <p>{sampleCopy}</p>}</div>
      <FeedbackActions {...feedback} leading={leading} />
    </div>
  </article>;
}

export default ResponseFeedback;
