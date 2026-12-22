import { readBudget } from "@/lib/actions/budget";
import { MonthPlan } from "@/components/finance/month-plan";
import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { todayLocal } from "@/lib/dates";
import { formatMoney, round2 } from "@/lib/billing/money";
import { entriesBetween, goalCurrent, monthEnd, monthlySeries, paymentsBetween } from "@/lib/finance/data";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MonthChart } from "@/components/finance/month-chart";
import { GoalBar } from "@/components/finance/goal-bar";
import { monthLabel } from "@/components/finance/month-picker";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Finanzas" };

export default async function FinancePage() {
  if (!(await requirePermission("billing.view"))) return <Forbidden what="Finanzas" />;
  const today = todayLocal();
  const ym = today.slice(0, 7);
  const from = `${ym}-01`;
  const to = monthEnd(ym);
  const [budget, series, pays, entries, owed, goals] = await Promise.all([
    readBudget(ym),
    monthlySeries(today, 12),
    paymentsBetween(from, to),
    entriesBetween(from, to),
    db()
      .select()
      .from(schema.invoices)
      .where(and(eq(schema.invoices.status, "issued"), eq(schema.invoices.kind, "invoice"))),
    db().select().from(schema.goals),
  ]);
  const income = round2(pays.reduce((n, p) => n + p.dop, 0) + entries.filter((e) => e.kind === "income").reduce((n, e) => n + e.dop, 0));
  const expense = round2(entries.filter((e) => e.kind === "expense").reduce((n, e) => n + e.dop, 0));
  const receivable = round2(owed.reduce((n, i) => n + (i.total - i.itbisWithheld - i.isrWithheld - i.amountPaid) * (i.currency === "USD" ? i.exchangeRate : 1), 0));
  const yearIncome = round2(series.filter((s) => s.month.startsWith(today.slice(0, 4))).reduce((n, s) => n + s.income, 0));
  const byCat = new Map<string, number>();
  for (const e of entries.filter((x) => x.kind === "expense")) byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.dop);
  const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
  const goalVals = await Promise.all(goals.map(async (g) => ({ g, current: await goalCurrent(g.metric, today, g.current) })));
  const kpis = [
    { label: `Ingresos · ${monthLabel(ym)}`, value: income, tone: "text-success" },
    { label: "Gastos del mes", value: expense, tone: "text-destructive" },
    { label: "Balance del mes", value: round2(income - expense), tone: income - expense >= 0 ? "" : "text-destructive" },
    { label: "Por cobrar", value: receivable, tone: "" },
    { label: `Ingresos ${today.slice(0, 4)}`, value: yearIncome, tone: "" },
  ];
  return (
    <>
      <PageHeader
        title="Finanzas"
        description="Cobros de tus facturas y movimientos manuales, en pesos."
        actions={
          <Button asChild>
            <Link href="/finanzas/movimientos">Registrar movimiento</Link>
          </Button>
        }
      />
      <div className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {kpis.map((k) => (
            <Card key={k.label} className="p-4">
              <p className="text-xs text-muted-foreground">{k.label}</p>
              <p className={`mt-1 text-xl font-semibold tabular-nums ${k.tone}`}>{formatMoney(k.value)}</p>
            </Card>
          ))}
        </div>
        <MonthPlan date={today} budget={budget} spent={entries.filter(e => e.kind === "expense" && e.date <= today).reduce((sum,e) => sum + e.dop,0)} />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Card>
            <CardHeader>
              <CardTitle>Ingresos y gastos</CardTitle>
            </CardHeader>
            <CardContent>
              <MonthChart data={series} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Gastos del mes por categoría</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              {cats.map(([c, v]) => (
                <div key={c} className="grid gap-1">
                  <div className="flex text-[13px]">
                    <span>{c}</span>
                    <span className="ml-auto tabular-nums text-muted-foreground">{formatMoney(v)}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-muted">
                    <div className="h-full rounded-full bg-destructive/70" style={{ width: `${Math.round((v / expense) * 100)}%` }} />
                  </div>
                </div>
              ))}
              {!cats.length && <p className="text-xs text-muted-foreground">Sin gastos este mes.</p>}
            </CardContent>
          </Card>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Metas</CardTitle>
            <Button asChild size="sm" variant="outline">
              <Link href="/finanzas/metas">Gestionar</Link>
            </Button>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            {goalVals.map(({ g, current }) => (
              <GoalBar key={g.id} name={g.name} current={current} target={g.target} dueDate={g.dueDate} />
            ))}
            {!goalVals.length && <p className="text-xs text-muted-foreground">Ponte una meta de ingresos y Matrix la medirá con tus cobros.</p>}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
