"use client";

import { FileCodeIcon, Loading03Icon, RotateCcwIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Icon as StrokeIcon } from "../../lib/icons";
import { Button } from "../../button/button";
import type { RunResult } from "./agent-run-types";
import { GithubMark } from "./agent-run-marks";
import { DiffCount } from "./diff-card";
import { StreamedText } from "./streamed-text";
import styles from "./agent-run.module.css";

export type PrState = "idle" | "opening" | "opened";

/** Five blocks split by the share of added and removed lines, the way a code host shows a diffstat. */
function DiffBar({ additions, deletions }: { additions: number; deletions: number }) {
  const total = additions + deletions || 1;
  const add = Math.round(5 * additions / total);
  const del = Math.min(5 - add, Math.round(5 * deletions / total));
  return <span className={styles.diffBar} aria-hidden="true">
    {Array.from({ length: 5 }, (_, i) => <span key={i} data-kind={i < add ? "add" : i < add + del ? "del" : undefined} />)}
  </span>;
}

/** Every label sits in one grid cell, so the button is always as wide as its longest label and never resizes. */
function PrLabel({ state, number }: { state: PrState; number?: number }) {
  return <span className={styles.labelStack}>
    <span data-on={state === "idle" || undefined} aria-hidden={state !== "idle" || undefined}><GithubMark className={styles.ghMark} aria-hidden="true" />Open pull request</span>
    <span data-on={state === "opening" || undefined} aria-hidden={state !== "opening" || undefined}><StrokeIcon icon={Loading03Icon} className={styles.spin} size={16} />Opening</span>
    <span data-on={state === "opened" || undefined} aria-hidden={state !== "opened" || undefined}><GithubMark className={styles.ghMark} aria-hidden="true" />PR #{number ?? ""} opened</span>
  </span>;
}

export function ResultPanel({ result, pr, prNumber, onOpenPr }: { result: RunResult; pr: PrState; prNumber?: number; onOpenPr: () => void }) {
  const additions = result.files.reduce((sum, file) => sum + file.additions, 0);
  const deletions = result.files.reduce((sum, file) => sum + file.deletions, 0);
  const files = result.files.length;
  return <div className={styles.result}>
    <StreamedText className={styles.summary} text={result.summary} />
    {files > 0 && <div className={styles.files}>
      <p className={styles.filesHead}>
        <span>{files} {files === 1 ? "file" : "files"} changed</span>
        <DiffCount additions={additions} deletions={deletions} />
      </p>
      <ul className={styles.fileList} aria-label="Files changed">
        {result.files.map(file => <li key={file.path} className={styles.fileRow}>
          <StrokeIcon icon={FileCodeIcon} className={styles.fileIcon} size={16} />
          <span className={styles.filePath} title={file.path}>{file.path}</span>
          <DiffCount additions={file.additions} deletions={file.deletions} />
          <DiffBar additions={file.additions} deletions={file.deletions} />
        </li>)}
      </ul>
    </div>}
    {(result.tests || result.checks?.length) && <ul className={styles.checks} aria-label="Checks">
      {result.tests && <li><StrokeIcon icon={Tick02Icon} size={16} />{result.tests.passed} of {result.tests.total} tests passed</li>}
      {result.checks?.map(check => <li key={check}><StrokeIcon icon={Tick02Icon} size={16} />{check}</li>)}
    </ul>}
    <div className={styles.resultActions}>
      <Button size="sm" data-pr={pr} aria-disabled={pr !== "idle" || undefined} onClick={onOpenPr}>
        <PrLabel state={pr} number={prNumber} />
      </Button>
    </div>
  </div>;
}

export function StoppedPanel({ onRestart }: { onRestart: () => void }) {
  return <div className={styles.result}>
    <p className={styles.summary}>The change was sent back twice, so the agent stopped. No files were written.</p>
    <div className={styles.resultActions}>
      <Button size="sm" variant="secondary" onClick={onRestart}><StrokeIcon icon={RotateCcwIcon} size={16} />Run again</Button>
    </div>
  </div>;
}
