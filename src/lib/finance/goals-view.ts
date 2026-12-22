import type { GoalConfidence, GoalKeyResult, GoalQuarter, GoalSource } from "@/components/arc/blocks/goal-tracker/goal-tracker-data";

type GoalRow = { id: string; name: string; metric: "income_month" | "income_year" | "billing_month" | "custom"; target: number; dueDate: string | null; createdAt: Date };

const DAY = 86_400_000;

/** Qué parte del plazo ya pasó (0–1), para comparar con lo logrado. */
function elapsed(g: GoalRow, today: string) {
  const now = new Date(`${today}T12:00:00Z`).getTime();
  if (g.metric === "income_month" || g.metric === "billing_month") {
    const d = new Date(now);
    const days = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    return d.getUTCDate() / days;
  }
  if (g.metric === "income_year") {
    const start = Date.UTC(new Date(now).getUTCFullYear(), 0, 1);
    return (now - start) / (365 * DAY);
  }
  if (!g.dueDate) return null;
  const start = g.createdAt.getTime();
  const end = new Date(`${g.dueDate}T23:59:59Z`).getTime();
  if (end <= start) return 1;
  return Math.min(1, Math.max(0, (now - start) / (end - start)));
}

export function goalConfidence(g: GoalRow, current: number, today: string): GoalConfidence {
  const done = g.target > 0 ? current / g.target : 1;
  if (done >= 1) return "on-track";
  const due = elapsed(g, today);
  if (due === null) return current > 0 ? "on-track" : "at-risk";
  if (done >= due * 0.9) return "on-track";
  if (done >= due * 0.6) return "at-risk";
  return "off-track";
}

const SCOPE: Record<GoalRow["metric"], string> = { income_month: "este mes", income_year: "este año", billing_month: "facturado este mes", custom: "" };

/** Una sola etapa (el año en curso) con dos grupos: lo que se mide solo y lo que anotas tú. */
export function goalsView(rows: { g: GoalRow; current: number }[], today: string, owner: { name: string; avatar?: string }, source: GoalSource): GoalQuarter[] {
  const kr = ({ g, current }: { g: GoalRow; current: number }): GoalKeyResult => ({
    id: g.id,
    title: g.metric === "custom" ? g.name : `${g.name} · ${SCOPE[g.metric]}`,
    start: 0,
    target: g.target,
    current,
    prefix: "RD$",
    confidence: goalConfidence(g, current, today),
    source: g.metric === "custom" ? undefined : source,
  });
  const auto = rows.filter((r) => r.g.metric !== "custom");
  const manual = rows.filter((r) => r.g.metric === "custom");
  const due = manual.map((r) => r.g.dueDate).filter(Boolean).sort()[0];
  return [
    {
      id: today.slice(0, 4),
      label: today.slice(0, 4),
      status: "active",
      meta: `${rows.length} ${rows.length === 1 ? "meta" : "metas"}`,
      footnote: due ? `Próximo plazo: ${due.split("-").reverse().join("/")}` : undefined,
      objectives: [
        ...(auto.length ? [{ id: "ingresos", title: "Ingresos (se actualizan solos)", owner, keyResults: auto.map(kr) }] : []),
        ...(manual.length ? [{ id: "propias", title: "Mis metas", owner, keyResults: manual.map(kr) }] : []),
      ],
    },
  ];
}
