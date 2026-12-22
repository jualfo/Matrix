import type { ReactNode } from "react";
import { v2Avatar } from "../../lib/v2-avatars";
import { HubSpotMark, IntercomMark, LinearMark, StripeMark, VercelMark } from "./goal-tracker-marks";

export type GoalConfidence = "on-track" | "at-risk" | "off-track";

export interface GoalSource {
  /** Where the number comes from, read out as "Synced from {name}". */
  name: string;
  /** A 14px mark drawn in currentColor. */
  icon?: ReactNode;
}

export interface GoalKeyResult {
  id: string;
  title: string;
  /** Value at the start of the quarter. Progress runs from start to target, so a target below start (latency, cost) works too. */
  start: number;
  target: number;
  current: number;
  /** Text before the number, such as "$". */
  prefix?: string;
  /** Text after the number, such as "%", " ms" or "k". */
  unit?: string;
  /** Decimal places shown and accepted. Defaults to 0. */
  decimals?: number;
  confidence: GoalConfidence;
  source?: GoalSource;
}

export interface GoalOwner {
  name: string;
  avatar?: string;
}

export interface GoalObjective {
  id: string;
  title: string;
  owner: GoalOwner;
  keyResults: GoalKeyResult[];
}

export interface GoalQuarter {
  id: string;
  /** Short label for the quarter selector, such as "Q4 2026". */
  label: string;
  /** Active quarters take check-ins, closed ones are read only, planning ones show the empty state. */
  status: "active" | "closed" | "planning";
  /** Header line, such as "Week 4 of 13" or "Closed Sep 30". */
  meta?: string;
  /** Footer line, such as "Next check-in due Fri, Oct 30". */
  footnote?: string;
  objectives: GoalObjective[];
}

export interface GoalCheckIn {
  quarterId: string;
  objectiveId: string;
  keyResultId: string;
  value: number;
  previousValue: number;
  confidence: GoalConfidence;
  note: string;
}

const clamp = (value: number) => Math.min(100, Math.max(0, value));

/** Progress of a key result from 0 to 100, measured from its start value to its target. */
export function keyResultProgress(kr: Pick<GoalKeyResult, "start" | "target" | "current">) {
  const span = kr.target - kr.start;
  if (span === 0) return kr.current === kr.target ? 100 : 0;
  return clamp(((kr.current - kr.start) / span) * 100);
}

/** An objective's progress is the mean of its key results. */
export function objectiveProgress(objective: GoalObjective) {
  if (!objective.keyResults.length) return 0;
  return objective.keyResults.reduce((sum, kr) => sum + keyResultProgress(kr), 0) / objective.keyResults.length;
}

const rank: Record<GoalConfidence, number> = { "on-track": 0, "at-risk": 1, "off-track": 2 };
const byRank: GoalConfidence[] = ["on-track", "at-risk", "off-track"];

/** An objective's confidence is the rounded mean of its key results' confidence. */
export function objectiveConfidence(objective: GoalObjective): GoalConfidence {
  if (!objective.keyResults.length) return "on-track";
  const mean = objective.keyResults.reduce((sum, kr) => sum + rank[kr.confidence], 0) / objective.keyResults.length;
  return byRank[Math.round(mean)] ?? "on-track";
}

export function quarterProgress(quarter: GoalQuarter) {
  if (!quarter.objectives.length) return 0;
  return quarter.objectives.reduce((sum, objective) => sum + objectiveProgress(objective), 0) / quarter.objectives.length;
}

export function formatGoalValue(kr: Pick<GoalKeyResult, "prefix" | "unit" | "decimals">, value: number) {
  const decimals = kr.decimals ?? 0;
  const number = value.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${kr.prefix ?? ""}${number}${kr.unit ?? ""}`;
}

const stripe: GoalSource = { name: "Stripe", icon: <StripeMark /> };
const linear: GoalSource = { name: "Linear", icon: <LinearMark /> };
const vercel: GoalSource = { name: "Vercel", icon: <VercelMark /> };
const intercom: GoalSource = { name: "Intercom", icon: <IntercomMark /> };
const hubspot: GoalSource = { name: "HubSpot", icon: <HubSpotMark /> };

const olivia = { name: "Olivia Bennett", avatar: v2Avatar("olivia-bennett") };
const ava = { name: "Ava Mitchell", avatar: v2Avatar("ava-mitchell") };
const hannah = { name: "Hannah Walsh", avatar: v2Avatar("hannah-walsh") };
const daniel = { name: "Daniel Kim", avatar: v2Avatar("daniel-kim") };
const emma = { name: "Emma Collins", avatar: v2Avatar("emma-collins") };

/** Sample quarters: Q3 closed, Q4 active (week 4, late October 2026), Q1 2027 still in planning. */
export const sampleGoalQuarters: GoalQuarter[] = [
  {
    id: "2026-q3",
    label: "Q3 2026",
    status: "closed",
    meta: "Closed Sep 30",
    footnote: "Final scores, read only",
    objectives: [
      {
        id: "usage-billing",
        title: "Launch usage based billing",
        owner: daniel,
        keyResults: [
          { id: "metered", title: "Metered billing live on every plan", start: 0, target: 100, current: 100, unit: "%", confidence: "on-track", source: linear },
          { id: "billing-tickets", title: "Billing tickets under 40 a week", start: 95, target: 40, current: 52, confidence: "at-risk", source: intercom },
          { id: "invoice-accuracy", title: "Invoice accuracy at 99.9%", start: 99.2, target: 99.9, current: 99.8, unit: "%", decimals: 1, confidence: "on-track", source: stripe },
        ],
      },
      {
        id: "infra-cost",
        title: "Cut infrastructure cost per workspace",
        owner: olivia,
        keyResults: [
          { id: "compute-cost", title: "Compute cost per workspace at $3.10", start: 4.2, target: 3.1, current: 3.35, prefix: "$", decimals: 2, confidence: "on-track", source: vercel },
          { id: "idle-previews", title: "Idle preview environments under 5%", start: 22, target: 5, current: 9, unit: "%", confidence: "on-track", source: vercel },
          { id: "cold-logs", title: "Logs move to cold storage after 14 days", start: 0, target: 100, current: 100, unit: "%", confidence: "on-track", source: linear },
        ],
      },
      {
        id: "self-serve-onboarding",
        title: "Make onboarding fully self serve",
        owner: emma,
        keyResults: [
          { id: "activation", title: "Activation within 24 hours at 45%", start: 31, target: 45, current: 38, unit: "%", confidence: "at-risk", source: hubspot },
          { id: "setup-guide", title: "Setup guide completion at 70%", start: 42, target: 70, current: 51, unit: "%", confidence: "off-track", source: hubspot },
          { id: "onboarding-calls", title: "Onboarding calls down 50%", start: 0, target: 50, current: 41, unit: "%", confidence: "on-track", source: intercom },
        ],
      },
    ],
  },
  {
    id: "2026-q4",
    label: "Q4 2026",
    status: "active",
    meta: "Week 4 of 13",
    footnote: "Next check-in due Fri, Oct 30",
    objectives: [
      {
        id: "fast-checkout",
        title: "Make checkout the fastest in the category",
        owner: olivia,
        keyResults: [
          { id: "checkout-p95", title: "Checkout p95 latency under 400 ms", start: 780, target: 400, current: 520, unit: " ms", confidence: "on-track", source: vercel },
          { id: "payment-success", title: "Payment success rate at 98.5%", start: 96.2, target: 98.5, current: 97.4, unit: "%", decimals: 1, confidence: "at-risk", source: stripe },
          { id: "one-click-upgrade", title: "One click upgrade live for all workspaces", start: 0, target: 100, current: 40, unit: "%", confidence: "on-track", source: linear },
        ],
      },
      {
        id: "self-serve-revenue",
        title: "Grow self serve revenue",
        owner: ava,
        keyResults: [
          { id: "new-mrr", title: "New self serve MRR to $180k", start: 0, target: 180, current: 112, prefix: "$", unit: "k", confidence: "on-track", source: stripe },
          { id: "trial-conversion", title: "Trial to paid conversion at 14%", start: 9.8, target: 14, current: 10.6, unit: "%", decimals: 1, confidence: "off-track", source: hubspot },
          { id: "annual-mix", title: "Annual plan mix at 40%", start: 28, target: 40, current: 33, unit: "%", confidence: "at-risk", source: stripe },
        ],
      },
      {
        id: "two-hour-answers",
        title: "Answer every customer within two hours",
        owner: hannah,
        keyResults: [
          { id: "first-response", title: "Median first response under 2 h", start: 5.4, target: 2, current: 2.6, unit: " h", decimals: 1, confidence: "on-track", source: intercom },
          { id: "csat", title: "Support CSAT at 95%", start: 89, target: 95, current: 92, unit: "%", confidence: "at-risk", source: intercom },
          { id: "aged-tickets", title: "Close the 160 aged tickets", start: 0, target: 160, current: 96, confidence: "on-track", source: linear },
        ],
      },
    ],
  },
  {
    id: "2027-q1",
    label: "Q1 2027",
    status: "planning",
    meta: "Planning",
    footnote: "Drafting opens Tue, Dec 1",
    objectives: [],
  },
];
