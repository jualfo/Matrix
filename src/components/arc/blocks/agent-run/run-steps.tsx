"use client";

import { ArrowDown01Icon, CornerUpLeftIcon, FileDiffIcon, FileEditIcon, FileTextIcon, Search01Icon, SparklesIcon, TerminalIcon } from "@hugeicons/core-free-icons";
import { Icon as StrokeIcon } from "../../lib/icons";
import { memo, type ReactNode } from "react";
import { motion } from "motion/react";
import { TextShimmer } from "../../text-shimmer/text-shimmer";
import type { RunStep, StepMark } from "./agent-run-types";
import { ApprovalCard, SettledChange } from "./diff-card";
import { GithubMark, NpmMark, TypescriptMark } from "./agent-run-marks";
import { Collapse, DrawCheck, Swap, easeOut, useMotionPrefs } from "./run-motion";
import styles from "./agent-run.module.css";
import { motionTokensV2 as motionTokens } from "../../lib/motion-tokens";

const STEP_ICONS = { think: SparklesIcon, read: FileTextIcon, search: Search01Icon, edit: FileEditIcon, terminal: TerminalIcon, review: FileDiffIcon } as const;

export function StepIcon({ mark }: { mark: StepMark }) {
  if (mark === "npm") return <NpmMark className={styles.brandMark} data-brand="npm" aria-hidden="true" />;
  if (mark === "typescript") return <TypescriptMark className={styles.brandMark} data-brand="typescript" aria-hidden="true" />;
  if (mark === "github") return <GithubMark className={styles.brandMark} aria-hidden="true" />;
  const Icon = STEP_ICONS[mark];
  return <StrokeIcon icon={Icon} size={16} />;
}

/** Seconds with one decimal under ten seconds, whole seconds above. */
export const stepTime = (ms: number) => ms < 10000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms / 1000)}s`;

/** The words a step reads as, for its current status. */
export function stepLabel(step: RunStep): { verb: string; target?: string } {
  if (step.status === "running") return { verb: step.verb, target: step.target };
  if (step.status === "waiting") return { verb: "Review", target: step.doneTarget ?? step.target };
  if (step.status === "rejected") return { verb: "Sent back", target: step.doneTarget ?? step.target };
  return { verb: step.doneVerb, target: step.doneTarget ?? step.target };
}

function Details({ step }: { step: RunStep }) {
  if (step.change) return <SettledChange change={step.change} rejected={step.status === "rejected"} reason={step.reason} />;
  return <div className={styles.details}>
    {step.text && <p className={styles.thought}>{step.text}</p>}
    {step.io && <div className={styles.io}>
      <code className={styles.ioInput}>{step.io.input}</code>
      <div className={styles.ioOutput}>{step.io.output.map((line, i) => <code key={i}>{line}</code>)}</div>
    </div>}
  </div>;
}

type RowProps = {
  step: RunStep;
  open: boolean;
  headId: string;
  onToggle: (id: string) => void;
  /** Shown in place of the details while the step waits for a decision. */
  gate?: { onApprove: () => void; onReject: (reason: string) => void };
};

/** Memoized: a finished step keeps the same object while the clock ticks, so only the live step renders on each beat. */
export const StepRow = memo(function StepRow({ step, open, headId, onToggle, gate }: RowProps) {
  const { reduce, height } = useMotionPrefs();
  const { verb, target } = stepLabel(step);
  const waiting = step.status === "waiting" && gate && step.change;
  const expandable = !waiting && Boolean(step.text || step.io || step.change);
  const panelId = `${headId}-details`;

  const content: ReactNode = <>
    <span className={styles.stepIcon}>{step.icon ?? <StepIcon mark={step.mark} />}</span>
    <span className={styles.stepLabel}>
      <Swap swapKey={`${step.status}:${verb}`} className={styles.verb}>
        {step.status === "running" ? <TextShimmer>{verb}</TextShimmer> : verb}
      </Swap>
      {target && <span className={styles.target}>{step.status === "rejected" ? <q>{step.reason ?? target}</q> : target}</span>}
      {step.status === "running" && step.progress && <span className={styles.count}>
        <span className={styles.countValue} style={{ minWidth: `${String(step.progress.total).length}ch` }}>{step.progress.value}</span> of {step.progress.total}
      </span>}
    </span>
    <span className={styles.stepTime}>{step.status === "done" && step.ms ? stepTime(step.ms) : ""}</span>
    <span className={styles.stepState} aria-hidden="true">
      {step.status === "done" && <DrawCheck />}
      {step.status === "rejected" && <StrokeIcon icon={CornerUpLeftIcon} size={14} />}
    </span>
    <span className={styles.chevronSlot} aria-hidden="true">{expandable && <StrokeIcon icon={ArrowDown01Icon} className={styles.chevron} size={16} />}</span>
  </>;

  return <motion.li className={styles.step} data-status={step.status} data-approved={step.change && step.status === "done" || undefined}
    initial={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}
    exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, height: 0, transition: { height, opacity: { duration: motionTokens.duration.instant } } }}
    transition={{ height, opacity: { duration: reduce ? 0 : motionTokens.duration.fast, ease: easeOut } }}>
    {expandable
      ? <button type="button" id={headId} className={styles.stepHead} aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => onToggle(step.id)}>{content}</button>
      : <div id={headId} className={styles.stepHead} tabIndex={-1}>{content}</div>}
    <Collapse open={Boolean(waiting) || (expandable && open)} id={panelId}>
      <div className={styles.stepBody}>
        {waiting && gate && step.change ? <ApprovalCard key={step.id} change={step.change} onApprove={gate.onApprove} onReject={gate.onReject} /> : <Details step={step} />}
      </div>
    </Collapse>
  </motion.li>;
});
