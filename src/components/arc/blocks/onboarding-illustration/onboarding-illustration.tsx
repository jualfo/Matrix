"use client";

import { Button } from "../../button/button";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";
import { ArrowLeft02Icon, ArrowRight02Icon, RotateCcwIcon } from "@hugeicons/core-free-icons";
import { Icon } from "../../lib/icons";
import { motionTokensV2 as motionTokens } from "../../lib/motion-tokens";
import styles from "./onboarding-illustration.module.css";

type Tone = "paper" | "shade" | "note";
type Shape = { x: number; y: number; w: number; h: number; r: number; rot: number; tone: Tone; o: number };
type Stroke = { x1: number; y1: number; x2: number; y2: number; accent: boolean };
type Scene = { label: string; shapes: Shape[]; strokes: Stroke[]; curve: number[]; curveOn: boolean; check: boolean };
type Pointer = { x: MotionValue<number>; y: MotionValue<number> };

const { spring, duration, blur } = motionTokens;
const easeEnter: [number, number, number, number] = [...motionTokens.ease.enter];
const easeStandard: [number, number, number, number] = [...motionTokens.ease.standard];
const still = { duration: 0 };
const round = (value: number) => Math.round(value * 10) / 10;
const s = (x: number, y: number, w: number, h: number, r: number, rot = 0, tone: Tone = "paper", o = 1): Shape => ({ x, y, w, h, r, rot, tone, o });
const l = (x1: number, y1: number, x2: number, y2: number, accent = false): Stroke => ({ x1, y1, x2, y2, accent });
const parked = (x: number, y: number) => [x, y, x, y, x, y, x, y];

/** Places a line in a rotated shape's local space, so text lines ride on a tilted page. */
function onShape(shape: Shape, x1: number, y1: number, x2: number, y2: number) {
  const a = (shape.rot * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  const px = (x: number, y: number) => round(shape.x + x * cos - y * sin);
  const py = (x: number, y: number) => round(shape.y + x * sin + y * cos);
  return l(px(x1, y1), py(x1, y1), px(x2, y2), py(x2, y2));
}

function ray(angle: number) {
  const a = (angle * Math.PI) / 180;
  return l(round(160 + Math.cos(a) * 64), round(92 + Math.sin(a) * 64), round(160 + Math.cos(a) * 74), round(92 + Math.sin(a) * 74));
}

const tab = s(120, 62, 44, 22, 7, 0, "shade");
const back = s(160, 108, 136, 88, 12, 0, "shade");
const front = s(160, 122, 144, 64, 11);
const arriving = s(258, 38, 48, 60, 6, 16, "note");
const tucked = s(160, 92, 20, 20, 10, 0, "paper", 0);

/** Every scene uses the same seven shapes, three lines, one curve and one check, so each piece can travel. */
const scenes: Scene[] = [
  {
    label: "An open, empty folder with a plus sign above it",
    shapes: [tab, back, s(112, 12, 44, 56, 5, -18, "paper", 0), s(166, 0, 44, 56, 5, 6, "paper", 0), s(214, 12, 44, 56, 5, 20, "paper", 0), s(294, 6, 44, 56, 5, 30, "note", 0), front],
    strokes: [l(148, 114, 172, 114), l(151, 36, 169, 36, true), l(160, 27, 160, 45, true)],
    curve: parked(226, 30), curveOn: false, check: false,
  },
  {
    label: "Documents flying into the open folder and stacking inside it",
    shapes: [tab, back, s(134, 80, 56, 72, 6, -10), s(158, 74, 56, 72, 6, -2), s(184, 80, 56, 72, 6, 9), arriving, front],
    strokes: [onShape(arriving, -14, -18, 14, -18), onShape(arriving, -14, -9, 10, -9), onShape(arriving, -14, 0, 4, 0)],
    curve: [226, 30, 214, 13, 198, 13, 190, 30], curveOn: true, check: false,
  },
  {
    label: "Three teammates gathered around one shared document",
    shapes: [s(160, 58, 40, 34, 17), s(160, 27, 22, 22, 11), s(88, 128, 46, 40, 20), s(88, 90, 28, 28, 14), s(232, 128, 46, 40, 20), s(232, 90, 28, 28, 14), s(160, 106, 72, 88, 8)],
    strokes: [l(138, 82, 174, 82), l(138, 94, 166, 94, true), l(138, 106, 178, 106)],
    curve: [214, 82, 204, 64, 184, 66, 173, 92], curveOn: true, check: false,
  },
  {
    label: "A finished badge with a check mark",
    shapes: [s(146, 156, 22, 52, 4, 16), s(174, 156, 22, 52, 4, -16), s(160, 92, 108, 108, 54, 0, "shade"), tucked, tucked, tucked, s(160, 92, 84, 84, 42)],
    strokes: [ray(-140), ray(-90), ray(-40)],
    curve: parked(160, 92), curveOn: false, check: true,
  },
];

export type OnboardingStep = { id: string; title: string; body: string };
const defaultSteps: OnboardingStep[] = [
  { id: "workspace", title: "Create your first workspace", body: "Keep project files and feedback together." },
  { id: "files", title: "Add your files", body: "Drop in documents, spreadsheets and PDFs. Folio keeps every version." },
  { id: "team", title: "Review together in one copy", body: "Invite teammates to comment on the same draft." },
  { id: "ready", title: "You’re ready to go", body: "Your workspace has four files and two teammates." },
] as const;
const defaultFinished: OnboardingStep = { id: "done", title: "Your workspace is open", body: "Replay the tour whenever you like." };
const depths = [0.4, 0.55, 0.7, 0.8, 0.9, 1, 1];
const defaultLabels = { skip: "Skip", back: "Back", next: "Next", start: "Get started", replay: "Replay intro", region: "Onboarding", steps: "Onboarding steps", complete: "Onboarding complete", step: (n: number, of: number) => `Step ${n} of ${of}` };

export interface OnboardingIllustrationProps {
  /** Four steps; each one drives one of the four illustrated scenes. */
  steps?: OnboardingStep[];
  /** Copy shown once the last step is confirmed. */
  finished?: OnboardingStep;
  labels?: Partial<typeof defaultLabels>;
  /** Called when the last step's primary button is pressed. */
  onComplete?: () => void;
  /** Called by Skip (instead of jumping to the last step) when set. */
  onSkip?: () => void;
}

const mix = (from: number[], to: number[], t: number) => from.map((value, index) => value + (to[index] - value) * t);
const toCurve = (p: number[]) => `M${p[0]} ${p[1]}C${p[2]} ${p[3]} ${p[4]} ${p[5]} ${p[6]} ${p[7]}`;

function useDepth(pointer: Pointer, depth: number) {
  const x = useTransform(pointer.x, (value) => value * depth);
  const y = useTransform(pointer.y, (value) => value * depth);
  return { x, y };
}

function MorphShape({ shape, instant, pointer, depth }: { shape: Shape; instant: boolean; pointer: Pointer; depth: number }) {
  const style = useDepth(pointer, depth);
  return (
    <motion.g initial={false} animate={{ x: shape.x, y: shape.y }} transition={instant ? still : { ...spring.smooth }}>
      <motion.rect
        className={`${styles.shape} ${styles[shape.tone]}`}
        style={style}
        initial={false}
        animate={{ attrX: -shape.w / 2, attrY: -shape.h / 2, width: shape.w, height: shape.h, rx: shape.r, rotate: shape.rot, opacity: shape.o }}
        transition={instant ? still : { default: { ...spring.morph }, opacity: { duration: duration.standard, ease: easeStandard } }}
      />
    </motion.g>
  );
}

function MorphStroke({ stroke, instant, pointer }: { stroke: Stroke; instant: boolean; pointer: Pointer }) {
  const style = useDepth(pointer, 1);
  return (
    <motion.line
      className={`${styles.stroke} ${stroke.accent ? styles.accent : ""}`}
      style={style}
      initial={false}
      animate={{ x1: stroke.x1, y1: stroke.y1, x2: stroke.x2, y2: stroke.y2 }}
      transition={instant ? still : { ...spring.smooth }}
    />
  );
}

/** Morphs a cubic curve by interpolating two equal point lists; a new target starts from wherever the curve is now. */
function MorphCurve({ points, visible, instant, pointer }: { points: number[]; visible: boolean; instant: boolean; pointer: Pointer }) {
  const style = useDepth(pointer, 1);
  const d = useMotionValue(toCurve(points));
  const current = useRef(points);
  useEffect(() => {
    const from = current.current;
    if (from === points) return;
    if (instant) { current.current = points; d.set(toCurve(points)); return; }
    const controls = animate(0, 1, { ...spring.morph, onUpdate: (t) => { current.current = mix(from, points, t); d.set(toCurve(current.current)); } });
    return () => controls.stop();
  }, [points, instant, d]);
  return <motion.path d={d} className={`${styles.stroke} ${styles.trail}`} style={style} initial={false} animate={{ opacity: visible ? 1 : 0 }} transition={instant ? still : { duration: duration.standard, ease: easeStandard }} />;
}

function Illustration({ scene, instant, pointer }: { scene: Scene; instant: boolean; pointer: Pointer }) {
  const checkStyle = useDepth(pointer, 1);
  return (
    <>
      {scene.shapes.map((shape, index) => <MorphShape key={index} shape={shape} depth={depths[index]} instant={instant} pointer={pointer} />)}
      <MorphCurve points={scene.curve} visible={scene.curveOn} instant={instant} pointer={pointer} />
      {scene.strokes.map((stroke, index) => <MorphStroke key={index} stroke={stroke} instant={instant} pointer={pointer} />)}
      <motion.path
        d="M143 93L155 105L178 80"
        className={`${styles.stroke} ${styles.accent} ${styles.check}`}
        style={checkStyle}
        initial={false}
        animate={{ pathLength: scene.check ? 1 : 0, opacity: scene.check ? 1 : 0 }}
        transition={instant ? still : scene.check ? { pathLength: { duration: duration.standard, ease: easeEnter }, opacity: { duration: 0.01 } } : { duration: duration.fast }}
      />
    </>
  );
}

export function OnboardingIllustration({ steps = defaultSteps, finished = defaultFinished, labels: labelsIn, onComplete, onSkip }: OnboardingIllustrationProps = {}) {
  const labels = { ...defaultLabels, ...labelsIn };
  const last = steps.length - 1;
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const reduce = useReducedMotion() ?? false;
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const pointer = { x: useSpring(rawX, spring.smooth), y: useSpring(rawY, spring.smooth) };
  const scene = scenes[step];
  const copy = done ? finished : steps[step];

  function go(next: number) {
    const target = Math.max(0, Math.min(last, next));
      setDone(false);
    setStep(target);
  }

  function handlePrimary() {
    if (done) go(0);
    else if (step === last) {
      setDone(true);
      onComplete?.();
    }
    else go(step + 1);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "ArrowRight" && !done && step < last) { event.preventDefault(); go(step + 1); }
    if (event.key === "ArrowLeft" && !done && step > 0) { event.preventDefault(); go(step - 1); }
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (reduce || event.pointerType !== "mouse" || !window.matchMedia("(hover: hover)").matches) return;
    const box = event.currentTarget.getBoundingClientRect();
    rawX.set(((event.clientX - box.left) / box.width - 0.5) * 12);
    rawY.set(((event.clientY - box.top) / box.height - 0.5) * 8);
  }

  function resetPointer() { rawX.set(0); rawY.set(0); }

  const primary = done ? { key: "replay", label: labels.replay } : step === last ? { key: "start", label: labels.start } : { key: "next", label: labels.next };
  const backDisabled = step === 0 || done;
  const textIn = reduce ? { opacity: 0 } : { opacity: 0, y: 6, filter: `blur(${blur.subtle}px)` };
  const textOut = reduce ? { opacity: 0 } : { opacity: 0, y: -4, filter: `blur(${blur.subtle}px)` };

  return (
    <section className={styles.card} data-frame-keep="" aria-label={labels.region} onKeyDown={handleKeyDown}>
      <div className={styles.stage} data-frame-keep="" onPointerMove={handlePointerMove} onPointerLeave={resetPointer}>
        <svg className={styles.art} viewBox="0 0 320 200" role="img" aria-label={scene.label}>
          <AnimatePresence initial={false}>
            <motion.g key={reduce ? `still-${step}` : "live"} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: duration.standard, ease: easeStandard }}>
              <Illustration scene={scene} instant={reduce} pointer={pointer} />
            </motion.g>
          </AnimatePresence>
        </svg>
        <AnimatePresence initial={false}>
          {!done && step < last ? (
            <Button variant="ghost" size="sm" type="button" className={styles.skip} onClick={() => (onSkip ? onSkip() : go(last))}>{labels.skip}</Button>
          ) : null}
        </AnimatePresence>
      </div>

      <div className={styles.body}>
        <div className={styles.copy} aria-live="polite">
          <AnimatePresence initial={false}>
            <motion.div key={copy.id} className={styles.copyItem} initial={textIn} animate={{ opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: duration.standard, ease: easeEnter } }} exit={{ ...textOut, transition: { duration: duration.exit, ease: easeStandard } }}>
              <h2>{copy.title}</h2>
              <p>{copy.body}</p>
              <span className={styles.srOnly}>{done ? labels.complete : labels.step(step + 1, steps.length)}</span>
            </motion.div>
          </AnimatePresence>
        </div>

        <div className={styles.footer}>
          <div className={styles.dots} role="group" aria-label={labels.steps}>
            {steps.map((item, index) => (
              <button key={item.id} type="button" className={styles.dot} aria-label={`${labels.step(index + 1, steps.length)}: ${item.title}`} aria-current={index === step ? "step" : undefined} onClick={() => go(index)}>
                <motion.span className={styles.dotMark} data-state={index === step ? "current" : index < step || done ? "complete" : "upcoming"} initial={false} animate={{ width: index === step ? 20 : 6 }} transition={reduce ? still : spring.morph} />
              </button>
            ))}
          </div>
          <div className={styles.actions}>
            <Button variant="secondary" size="sm" type="button" className={styles.back} aria-disabled={backDisabled} onClick={() => { if (!backDisabled) go(step - 1); }}>
              <Icon icon={ArrowLeft02Icon} size={16} />
              <span className={styles.backLabel}>{labels.back}</span>
            </Button>
            <Button size="sm" type="button" className={styles.primary} onClick={handlePrimary}>
              {primary.key === "replay" && <Icon icon={RotateCcwIcon} size={16} />}
              {primary.label}
              {primary.key === "next" && <Icon icon={ArrowRight02Icon} size={16} />}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

export default OnboardingIllustration;
