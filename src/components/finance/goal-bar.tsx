import { formatMoney } from "@/lib/billing/money";

export function GoalBar({ name, current, target, dueDate }: { name: string; current: number; target: number; dueDate: string | null }) {
  const pct = Math.min(100, Math.round((current / target) * 100));
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline gap-2 text-[13px]">
        <span className="font-medium">{name}</span>
        <span className="ml-auto tabular-nums text-muted-foreground">
          {formatMoney(current)} / {formatMoney(target)}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div className={`h-full rounded-full ${pct >= 100 ? "bg-success" : "bg-primary"}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-[11px] text-muted-foreground">
        {pct}%{dueDate ? ` · hasta ${dueDate}` : ""}
      </span>
    </div>
  );
}
