"use client";

import { Button } from "../button/button";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { ArrowLeft02Icon, ArrowRight02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "../lib/icons";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";
import { motionTokensV2 as motionTokens } from "../lib/motion-tokens";
import styles from "./multi-step-form.module.css";

export type FormStep = { id: string; title: string; description?: string; content: ReactNode };
export type MultiStepFormProps = { steps: FormStep[]; onComplete?: () => void | Promise<void>; nextLabel?: string; completeLabel?: string; initialStep?: number; backLabel?: string; successTitle?: string; successNote?: string };
const exitFade = { duration: motionTokens.duration.instant, ease: [...motionTokens.ease.standard] } as const;
const stepVariants: Variants = {
  enter: (direction: number) => ({ opacity: 0, x: 20 * direction }),
  center: { opacity: 1, x: 0 },
  exit: (direction: number) => ({ opacity: 0, x: -20 * direction, transition: { x: motionTokens.spring.smooth, opacity: exitFade } }),
};
/** Short text that changes with state rises in with a soft blur; the old text leaves the opposite way, faster. */
const textVariants: Variants = {
  enter: (direction = 1) => ({ opacity: 0, y: `${.3 * direction}em`, filter: `blur(${motionTokens.blur.subtle}px)` }),
  center: { opacity: 1, y: 0, filter: "blur(0px)" },
  exit: (direction = 1) => ({ opacity: 0, y: `${-.3 * direction}em`, filter: `blur(${motionTokens.blur.subtle}px)`, transition: exitFade }),
};
const textEnter = { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] } as const;

function SwapText({ value, direction = 1, reduced, className }: { value: ReactNode; direction?: number; reduced: boolean; className?: string }) {
  return <span className={`${styles.swap} ${className ?? ""}`} aria-hidden="true"><AnimatePresence initial={false} custom={direction}>
    <motion.span key={String(value)} custom={direction} variants={textVariants} initial={reduced ? false : "enter"} animate="center" exit={reduced ? undefined : "exit"} transition={reduced ? { duration: 0 } : textEnter}>{value}</motion.span>
  </AnimatePresence></span>;
}


export function MultiStepForm({ steps, onComplete, nextLabel = "Continuar", completeLabel = "Terminar", initialStep = 0, backLabel = "Atrás", successTitle = "Listo", successNote = "Se guardó." }: MultiStepFormProps) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(Math.min(Math.max(initialStep, 0), Math.max(steps.length - 1, 0)));
  const [direction, setDirection] = useState(1);
  const [complete, setComplete] = useState(false);
  const [height, setHeight] = useState<number | "auto">("auto");
  const stepTitleRef = useRef<HTMLLegendElement | null>(null);
  const successTitleRef = useRef<HTMLHeadingElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef(false);
  const successId = useId();
  const reduced = useReducedMotion() ?? false;

  useEffect(() => {
    if (!pendingFocus.current) return;
    pendingFocus.current = false;
    (complete ? successTitleRef.current : stepTitleRef.current)?.focus();
  }, [complete, step]);

  // The shell follows the height of the step that is arriving, so a taller or shorter step never jumps the actions.
  const measure = useCallback((node: HTMLElement | null) => {
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setHeight(entry.borderBoxSize?.[0]?.blockSize ?? node.offsetHeight));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  if (!steps.length) return null;
  const current = steps[step];
  const last = step === steps.length - 1;
  const slide = reduced ? { duration: 0 } : { x: motionTokens.spring.smooth, opacity: textEnter };
  const clip = (value: boolean) => { if (viewportRef.current) viewportRef.current.dataset.resizing = String(value); };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    pendingFocus.current = true;
    if (!last) { setDirection(1); setStep(value => value + 1); return; }
    // Al terminar se espera a onComplete: si falla, el formulario se queda y muestra el error.
    setBusy(true);
    try {
      await onComplete?.();
      setComplete(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      setBusy(false);
    }
  }
  return <form className={styles.form} onSubmit={submit} aria-label="Formulario por pasos">
    <nav className={styles.progress} aria-label={`Progreso: paso ${step + 1} de ${steps.length}`}>
      <ol className={styles.progressList}>
        {steps.map((item, index) => <li className={`${styles.progressItem} ${index < step || (complete && index === step) ? styles.complete : ""} ${index === step && !complete ? styles.current : ""}`} key={item.id} aria-current={index === step ? "step" : undefined}>
          <span className={styles.progressMarker} aria-hidden="true"><AnimatePresence initial={false}>
            {index < step || (complete && index === step)
              ? <motion.svg key="done" className={styles.markerGlyph} viewBox="0 0 24 24" width={11} height={11} fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" initial={reduced ? false : { opacity: 0, scale: .6 }} animate={{ opacity: 1, scale: 1 }} exit={reduced ? undefined : { opacity: 0, scale: .85, transition: exitFade }} transition={reduced ? { duration: 0 } : motionTokens.spring.snappy}>
                <motion.path d="M4 12.5 9 17.5 20 6.5" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={reduced ? { duration: 0 } : { duration: motionTokens.duration.considered, ease: [...motionTokens.ease.enter] }} />
              </motion.svg>
              : <motion.span key="number" className={styles.markerGlyph} initial={reduced ? false : { opacity: 0, scale: .85, filter: `blur(${motionTokens.blur.subtle}px)` }} animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }} exit={reduced ? undefined : { opacity: 0, scale: .85, transition: exitFade }} transition={reduced ? { duration: 0 } : motionTokens.spring.snappy}>{index + 1}</motion.span>}
          </AnimatePresence></span>
          <span className={styles.progressLabel} data-label={item.title}>{item.title}</span>
        </li>)}
      </ol>
      <span className={styles.progressCount} aria-hidden="true">Paso <SwapText value={step + 1} direction={direction} reduced={reduced} className={styles.countValue} /> de {steps.length}</span>
      <span className={styles.srOnly} aria-live="polite">Paso {step + 1} de {steps.length}</span>
    </nav>
    <motion.div ref={viewportRef} className={styles.viewport} initial={false} animate={{ height }} transition={reduced ? { duration: 0 } : motionTokens.spring.smooth} onAnimationStart={() => clip(true)} onAnimationComplete={() => clip(false)}>
      <AnimatePresence initial={false} custom={direction}>
        {complete
          ? <motion.section ref={measure} key="complete" className={styles.success} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? { duration: 0 } : { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }} aria-labelledby={successId} role="status">
            <span className={styles.successIcon} aria-hidden="true"><svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><motion.path d="M4 12.5 9 17.5 20 6.5" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={reduced ? { duration: 0 } : { duration: motionTokens.duration.considered, ease: [...motionTokens.ease.enter] }} /></svg></span>
            <motion.h2 id={successId} ref={successTitleRef} tabIndex={-1} initial={reduced ? false : { opacity: 0, y: "0.3em", filter: `blur(${motionTokens.blur.subtle}px)` }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={reduced ? { duration: 0 } : { ...textEnter }}>{successTitle}</motion.h2>
            <motion.p className={styles.successNote} initial={reduced ? false : { opacity: 0, y: "0.3em" }} animate={{ opacity: 1, y: 0 }} transition={reduced ? { duration: 0 } : { ...textEnter }}>{successNote}</motion.p>
          </motion.section>
          : <motion.fieldset ref={measure} key={current.id} className={styles.step} custom={direction} variants={stepVariants} initial={reduced ? false : "enter"} animate="center" exit={reduced ? undefined : "exit"} transition={slide}>
            <legend ref={(node: HTMLLegendElement | null) => { if (node) stepTitleRef.current = node; }} tabIndex={-1}>{current.title}</legend>
            {current.description && <p className={styles.description}>{current.description}</p>}<div className={styles.content}>{current.content}</div>
          </motion.fieldset>}
      </AnimatePresence>
    </motion.div>
    <AnimatePresence initial={false}>
      {!complete && <motion.div key="actions" className={styles.actionsShell} exit={reduced ? undefined : { opacity: 0, height: 0, overflow: "hidden", transition: { height: motionTokens.spring.smooth, opacity: exitFade } }}>
        {error && <p role="alert" style={{ color: "var(--danger, #ef4444)", fontSize: 12, margin: "0 0 8px" }}>{error}</p>}<div className={styles.actions}><Button variant="secondary" size="sm" type="button" onClick={() => { pendingFocus.current = true; setDirection(-1); setStep(value => Math.max(0, value - 1)); }} disabled={step === 0}><Icon icon={ArrowLeft02Icon} size={16} /> {backLabel}</Button><Button size="sm" type="submit" loading={busy}>{last ? completeLabel : nextLabel}<Icon icon={ArrowRight02Icon} size={16} /></Button></div>
      </motion.div>}
    </AnimatePresence>
  </form>;
}

export default MultiStepForm;
