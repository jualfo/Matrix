import "server-only";
import { buildMetric, type Metric } from "@/components/arc/blocks/activity-terrain/terrain-data";
import type { GhEvent } from "@/lib/github";

const TZ_OFFSET_H = -4; // Santo Domingo, sin horario de verano.
const WEEKS = 4;
const DAY_MS = 86_400_000;

/** Celda día×hora (lunes = 0) en hora de Santo Domingo. */
function cell(iso: string) {
  const local = new Date(new Date(iso).getTime() + TZ_OFFSET_H * 3_600_000);
  const d = (local.getUTCDay() + 6) % 7;
  return d * 24 + local.getUTCHours();
}

/**
 * Convierte los eventos de GitHub en tres terrenos (commits, pull requests, issues y comentarios):
 * las últimas 4 semanas superpuestas por día y hora, comparadas con las 4 anteriores.
 */
export function gitTerrain(events: GhEvent[], now = Date.now()): { metrics: Metric[]; repos: number; from: Date } {
  const cut = now - WEEKS * 7 * DAY_MS;
  const prevCut = cut - WEEKS * 7 * DAY_MS;
  const zero = () => Array<number>(168).fill(0);
  const cur = { commits: zero(), prs: zero(), issues: zero() };
  const prev = { commits: zero(), prs: zero(), issues: zero() };
  const repos = new Set<string>();
  for (const e of events) {
    const t = new Date(e.created_at).getTime();
    if (t < prevCut) continue;
    const bucket = t >= cut ? cur : prev;
    const i = cell(e.created_at);
    if (t >= cut) repos.add(e.repo.name);
    if (e.type === "PushEvent") bucket.commits[i] += e.payload.distinct_size ?? e.payload.size ?? e.payload.commits?.length ?? 1;
    else if (e.type === "PullRequestEvent" || e.type === "PullRequestReviewEvent" || e.type === "PullRequestReviewCommentEvent") bucket.prs[i] += 1;
    else if (e.type === "IssuesEvent" || e.type === "IssueCommentEvent") bucket.issues[i] += 1;
  }
  return {
    repos: repos.size,
    from: new Date(cut),
    metrics: [
      buildMetric("commits", { label: "Commits", unit: "commits", one: "commit", tone: 0, upIsGood: true }, cur.commits, prev.commits),
      buildMetric("prs", { label: "Pull requests", unit: "acciones en PRs", one: "acción en PRs", tone: 0, upIsGood: true }, cur.prs, prev.prs),
      buildMetric("issues", { label: "Issues", unit: "issues y comentarios", one: "issue o comentario", tone: 1, upIsGood: false }, cur.issues, prev.issues),
    ],
  };
}
