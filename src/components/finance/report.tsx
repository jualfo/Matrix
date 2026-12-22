"use client";
import { DonutChart } from "@/components/arc/donut-chart/donut-chart";
import { formatMoney } from "@/lib/billing/money";
import { cn } from "@/lib/utils";

type Slice = { label: string; value: number };
export type ReportData = { expenseByCategory: Slice[]; incomeBySource: Slice[]; incomeByPerson: Slice[]; split: Slice[]; totalIncome: number; totalExpense: number };

const PALETTE = ["#22c55e", "#3b82f6", "#f59e0b", "#a855f7", "#ef4444", "#14b8a6", "#ec4899", "#64748b", "#84cc16", "#f97316", "#06b6d4", "#eab308"];
const fmt = (n: number) => formatMoney(n);
const asData = (rows: Slice[], colors?: Record<string, string>) => rows.filter((r) => r.value > 0).map((r, i) => ({ key: r.label, label: r.label, value: r.value, color: colors?.[r.label] ?? PALETTE[i % PALETTE.length] }));

export function FinanceReport({ data, showSplit }: { data: ReportData; showSplit: boolean }) {
  const net = Math.round((data.totalIncome - data.totalExpense) * 100) / 100;
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Kpi label="Ingresos" value={fmt(data.totalIncome)} tone="text-success" />
        <Kpi label="Gastos" value={fmt(data.totalExpense)} tone="text-destructive" />
        <Kpi label={net >= 0 ? "Te queda" : "Te falta"} value={fmt(Math.abs(net))} tone={net >= 0 ? "text-success" : "text-destructive"} />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Gastos por categoría">
          <DonutChart data={asData(data.expenseByCategory)} label="Gastos por categoría" formatValue={fmt} totalLabel="Gastos" maxSegments={8} otherLabel="Otras" emptyLabel="Sin gastos en este periodo" />
        </Panel>
        <Panel title="Ingresos por origen">
          <DonutChart data={asData(data.incomeBySource)} label="Ingresos por origen" formatValue={fmt} totalLabel="Ingresos" maxSegments={8} otherLabel="Otros" emptyLabel="Sin ingresos en este periodo" />
        </Panel>
        <Panel title="Quién aporta a la casa">
          <DonutChart data={asData(data.incomeByPerson)} label="Ingresos por persona" formatValue={fmt} totalLabel="Ingresos" emptyLabel="Sin ingresos en este periodo" />
        </Panel>
        {showSplit && (
          <Panel title="Gastos: negocio frente a casa">
            <DonutChart data={asData(data.split, { Negocio: "#3b82f6", Casa: "#f59e0b" })} label="Gastos de negocio y de casa" formatValue={fmt} totalLabel="Gastos" emptyLabel="Sin gastos en este periodo" />
          </Panel>
        )}
      </div>
    </div>
  );
}

function Kpi({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("mt-1 text-xl font-semibold tabular-nums", tone)}>{value}</p>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-3 rounded-xl border border-border bg-card p-4">
      <h2 className="text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}
