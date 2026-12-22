"use client";

import { ArrowDown01Icon, CircleIcon, CircleMinusIcon, HandIcon, ListChecksIcon, Loading03Icon, PlayIcon, RotateCcwIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Icon as StrokeIcon } from "../../lib/icons";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useInView } from "motion/react";
import { motionTokensV2 as motionTokens } from "../../lib/motion-tokens";

import { Button } from "../../button/button";
import { TextShimmer } from "../../text-shimmer/text-shimmer";
import { Tooltip } from "../../tooltip/tooltip";
import type { AgentModel, AgentRunState, ProposedChange, PullRequest, RunScript, RunStatus } from "./agent-run-types";
import { ClaudeMark } from "./agent-run-marks";
import { SAMPLE_MODEL_NAME, SAMPLE_TASK, sampleScript } from "./agent-run-data";
import { Collapse, Swap, useMotionPrefs } from "./run-motion";
import { ResultPanel, StoppedPanel, type PrState } from "./run-result";
import { StepRow, stepLabel } from "./run-steps";
import { useSimulatedRun } from "./use-simulated-run";
import styles from "./agent-run.module.css";

export type * from "./agent-run-types";
export { useSimulatedRun } from "./use-simulated-run";
export { sampleScript } from "./agent-run-data";

export interface AgentRunProps {
  /** What the agent was asked to do. */
  task?: string;
  /** The model doing the work, with its mark. Defaults to Claude Sonnet 5.5. */
  model?: AgentModel;
  /** The scripted run to simulate. Ignored when `run` is set. */
  script?: RunScript;
  /** A live run from your agent runtime. Leave it out to simulate `script`. */
  run?: AgentRunState;
  /** Start the simulation as soon as the card is on screen. Defaults to true. */
  autoPlay?: boolean;
  /** Called when someone approves a proposed change. A simulation then carries on writing it. */
  onApprove?: (change: ProposedChange) => void;
  /** Called with the note when someone rejects a change. A simulation revises once, then stops on a second rejection. */
  onReject?: (change: ProposedChange, reason: string) => void;
  /** Opens a pull request from the result. Without it the preview simulates one. Throw to report a failure. */
  onOpenPullRequest?: () => Promise<PullRequest | void> | PullRequest | void;
  /** Called by Restart run. A simulation restarts on its own. */
  onRestart?: () => void;
  /** Oculta el botón de reiniciar (para ejecuciones reales que no se pueden repetir desde aquí). */
  hideRestart?: boolean;
  className?: string;
}

const STATUS: Record<RunStatus, string> = { idle: "Listo", working: "Trabajando", waiting: "Esperándote", done: "Hecho", stopped: "Detenido" };
const DEFAULT_MODEL: AgentModel = { name: SAMPLE_MODEL_NAME, mark: <ClaudeMark aria-hidden="true" /> };

/** A ticking clock: 0:07, 1:04. */
const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
/** A finished duration: 14s, 1m 04s. */
const total = (ms: number) => {
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
};

function StatusIcon({ status }: { status: RunStatus }) {
  if (status === "working") return <StrokeIcon icon={Loading03Icon} size={14} className={`${styles.statusIcon} ${styles.spin}`} />;
  if (status === "waiting") return <StrokeIcon icon={HandIcon} size={14} className={styles.statusIcon} />;
  if (status === "done") return <StrokeIcon icon={Tick02Icon} size={14} className={styles.statusIcon} />;
  if (status === "stopped") return <StrokeIcon icon={CircleMinusIcon} size={14} className={styles.statusIcon} />;
  return <StrokeIcon icon={CircleIcon} size={14} className={styles.statusIcon} />;
}

/**
 * One AI coding agent working through a task: steps stream in with the live one shimmering, tool calls open in place,
 * the agent stops on a diff for your approval before it writes, and the run folds into a result with a pull request.
 * With no props it plays a simulated run; nothing is read, written or executed.
 */
export function AgentRun({ task = SAMPLE_TASK, model = DEFAULT_MODEL, script = sampleScript, run, autoPlay = true, onApprove, onReject, onOpenPullRequest, onRestart, hideRestart = false, className }: AgentRunProps) {
  const ids = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const root = useRef<HTMLElement>(null);
  const inView = useInView(root, { amount: .2 });
  const { reduce, height } = useMotionPrefs();
  const sim = useSimulatedRun(script, { running: !run && inView });
  const { start } = sim;
  const state = run ?? sim.state;
  const { status, steps, result } = state;
  const finished = status === "done" || status === "stopped";

  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [historyOpen, setHistoryOpen] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [pr, setPr] = useState<{ state: PrState; number?: number; url?: string }>({ state: "idle" });
  const [notice, setNotice] = useState("");
  const prTimer = useRef<number | undefined>(undefined);

  useEffect(() => { if (!run && autoPlay && inView) start(); }, [run, autoPlay, inView, start]);
  useEffect(() => () => window.clearTimeout(prTimer.current), []);

  const headId = useCallback((stepId: string) => `${ids}-step-${stepId}`, [ids]);
  const focusStep = useCallback((stepId: string) => requestAnimationFrame(() => document.getElementById(headId(stepId))?.focus({ preventScroll: true })), [headId]);
  const toggle = useCallback((stepId: string) => setOpen(current => ({ ...current, [stepId]: !current[stepId] })), []);

  const waiting = steps.find(step => step.status === "waiting" && step.change);
  const waitingRef = useRef(waiting);
  useEffect(() => { waitingRef.current = waiting; });

  const { approve: simApprove, reject: simReject, restart: simRestart } = sim;
  const live = Boolean(run);
  const approve = useCallback(() => {
    const step = waitingRef.current;
    if (!step?.change) return;
    onApprove?.(step.change);
    if (!live) simApprove();
    focusStep(step.id);
  }, [onApprove, live, simApprove, focusStep]);
  const reject = useCallback((reason: string) => {
    const step = waitingRef.current;
    if (!step?.change) return;
    onReject?.(step.change, reason);
    if (!live) simReject(reason);
    focusStep(step.id);
  }, [onReject, live, simReject, focusStep]);
  const gate = useMemo(() => ({ onApprove: approve, onReject: reject }), [approve, reject]);

  const restart = () => {
    window.clearTimeout(prTimer.current);
    setOpen({});
    setStepsOpen(false);
    setHistoryOpen(false);
    setPr({ state: "idle" });
    setNotice("");
    onRestart?.();
    if (!live) simRestart();
  };

  const openPr = async () => {
    if (pr.state === "opened" && pr.url) { window.open(pr.url, "_blank", "noopener,noreferrer"); return; }
    if (pr.state !== "idle") return;
    setPr({ state: "opening" });
    setNotice("");
    if (!onOpenPullRequest) {
      prTimer.current = window.setTimeout(() => {
        const number = script.pullRequest?.number ?? 482;
        setPr({ state: "opened", number });
        setNotice(`Simulated: pull request #${number} opened. Nothing was sent to GitHub.`);
      }, 900);
      return;
    }
    try {
      const opened = await onOpenPullRequest();
      const number = opened?.number ?? script.pullRequest?.number;
      setPr({ state: "opened", number, url: opened?.url });
      setNotice(`Pull request${number ? ` #${number}` : ""} opened.`);
    } catch {
      setPr({ state: "idle" });
      setNotice("The pull request could not be opened. Try again.");
    }
  };

  const current = steps[steps.length - 1];
  const announce = status === "working" && current?.status === "running" ? (() => { const { verb, target } = stepLabel(current); return [verb, target].filter(Boolean).join(" "); })()
    : status === "waiting" && waiting?.change ? `Waiting for you. Review the changes to ${waiting.change.files.length} files, then approve or reject.`
    : status === "done" ? `Hecho en ${total(state.elapsedMs)}.`
    : status === "stopped" ? "Detenido."
    : "";

  const listOpen = !finished || stepsOpen;
  // Keep the current tool and approval visible. Never fold an open detail.
  const protectedIndex = steps.findIndex(step => open[step.id] || step.status === "waiting");
  const earlier = finished ? 0 : Math.max(0, Math.min(steps.length - 5, protectedIndex < 0 ? steps.length : protectedIndex));
  const listId = `${ids}-steps`;

  return <section ref={root} className={[styles.root, className].filter(Boolean).join(" ")} aria-labelledby={`${ids}-task`}>
    <header className={styles.header}>
      <div className={styles.titleRow}>
        <h3 id={`${ids}-task`} className={styles.task}>{task}</h3>
        {!hideRestart && <Tooltip content="Reiniciar">
          <Button variant="ghost" size="sm" className={styles.iconButton} aria-label="Reiniciar" onClick={restart}>
            <StrokeIcon icon={RotateCcwIcon} size={16} />
          </Button>
        </Tooltip>}
      </div>
      <div className={styles.metaRow}>
        <span className={styles.model}>{model.mark && <span className={styles.modelMark}>{model.mark}</span>}{model.name}</span>
        <span className={styles.statusLine}>
          <span className={`${styles.status} v2-badge`} data-tone={status === "working" ? "blue" : status === "waiting" ? "amber" : status === "done" ? "green" : "neutral"} data-status={status}>
            <Swap swapKey={status}><StatusIcon status={status} />{status === "working" ? <TextShimmer>{STATUS.working}</TextShimmer> : STATUS[status]}</Swap>
          </span>
          <span className={styles.timer} role="timer" aria-label={`Tiempo: ${clock(state.elapsedMs)}`}>{clock(state.elapsedMs)}</span>
        </span>
      </div>
    </header>

    <div className={styles.stepsArea}>
      <Collapse open={finished}>
        <Button size="sm" variant="ghost" type="button" className={styles.fold} aria-expanded={stepsOpen} aria-controls={listId} onClick={() => setStepsOpen(value => !value)}>
          <StrokeIcon icon={ListChecksIcon} className={styles.stepIcon} size={16} />
          <span>{steps.length} pasos · {total(state.elapsedMs)}</span>
          <StrokeIcon icon={ArrowDown01Icon} className={styles.chevron} size={16} />
        </Button>
      </Collapse>
      <motion.div id={listId} className={styles.listWrap} initial={false} inert={!listOpen}
        animate={{ height: listOpen ? "auto" : 0, opacity: listOpen ? 1 : 0 }}
        transition={{ height, opacity: { duration: reduce ? 0 : listOpen ? motionTokens.duration.fast : motionTokens.duration.instant } }}>
        {earlier > 0 && <Button size="sm" variant="ghost" type="button" className={styles.fold} aria-expanded={historyOpen} aria-controls={`${listId}-rows`}
          onClick={() => setHistoryOpen(value => !value)}>
          <StrokeIcon icon={ListChecksIcon} size={16} />
          {earlier} {earlier === 1 ? "paso anterior" : "pasos anteriores"}
          <StrokeIcon icon={ArrowDown01Icon} className={styles.chevron} size={16} />
        </Button>}
        <ol id={`${listId}-rows`} className={styles.steps} aria-label="Pasos">
          <AnimatePresence initial={false}>
            {steps.slice(historyOpen ? 0 : earlier).map(step => <StepRow key={step.id} step={step} open={Boolean(open[step.id])} headId={headId(step.id)} onToggle={toggle} gate={step.status === "waiting" ? gate : undefined} />)}
          </AnimatePresence>
        </ol>
      </motion.div>
      {status === "idle" && !autoPlay && !run && <div className={styles.ready}>
        <p>The agent is ready to start.</p>
        <Button size="sm" onClick={start}><StrokeIcon icon={PlayIcon} size={16} />Start run</Button>
      </div>}
    </div>

    <Collapse open={status === "done" && Boolean(result)} label="Result">
      {result && <ResultPanel result={result} pr={pr.state} prNumber={pr.number} onOpenPr={openPr} />}
    </Collapse>
    <Collapse open={status === "stopped"} label="Run stopped">
      <StoppedPanel onRestart={restart} />
    </Collapse>

    <p className={styles.srOnly} aria-live="polite">{announce}</p>
    <p className={styles.srOnly} aria-live="polite">{notice}</p>
  </section>;
}

export default AgentRun;
