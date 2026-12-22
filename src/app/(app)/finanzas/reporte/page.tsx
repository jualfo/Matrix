import Link from "next/link";
import { todayLocal } from "@/lib/dates";
import { round2 } from "@/lib/billing/money";
import { entriesBetween, monthEnd, paymentsBetween } from "@/lib/finance/data";
import { PageHeader } from "@/components/ui/page-header";
import { MonthPicker } from "@/components/finance/month-picker";
import { FinanceReport, type ReportData } from "@/components/finance/report";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Reporte de gastos e ingresos" };

const RANGES = { mes: "Mes", ano: "Año" } as const;

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ mes?: string; rango?: string; ambito?: string }> }) {
  if (!(await requirePermission("billing.view"))) return <Forbidden what="Finanzas" />;
  const sp = await searchParams;
  const today = todayLocal();
  const ym = sp.mes && /^\d{4}-\d{2}$/.test(sp.mes) ? sp.mes : today.slice(0, 7);
  const rango = sp.rango === "ano" ? "ano" : "mes";
  const ambito = sp.ambito === "negocio" ? "business" : sp.ambito === "casa" ? "personal" : null;
  const from = rango === "ano" ? `${ym.slice(0, 4)}-01-01` : `${ym}-01`;
  const to = rango === "ano" ? `${ym.slice(0, 4)}-12-31` : monthEnd(ym);
  const [pays, entries] = await Promise.all([ambito === "personal" ? Promise.resolve([]) : paymentsBetween(from, to), entriesBetween(from, to, undefined, ambito ?? undefined)]);

  const sum = (rows: { key: string; v: number }[]) => {
    const m = new Map<string, number>();
    for (const r of rows) m.set(r.key, (m.get(r.key) ?? 0) + r.v);
    return [...m.entries()].map(([label, value]) => ({ label, value: round2(value) })).sort((a, b) => b.value - a.value);
  };
  const expenses = entries.filter((e) => e.kind === "expense");
  const incomes = entries.filter((e) => e.kind === "income");
  const data: ReportData = {
    expenseByCategory: sum(expenses.map((e) => ({ key: e.category, v: e.dop }))),
    incomeBySource: sum([...pays.map((p) => ({ key: "Cobros de facturas", v: p.dop })), ...incomes.map((e) => ({ key: e.category, v: e.dop }))]),
    incomeByPerson: sum([...pays.map((p) => ({ key: "Yo (facturación)", v: p.dop })), ...incomes.map((e) => ({ key: e.person ?? (e.scope === "business" ? "Yo (negocio)" : "Sin indicar"), v: e.dop }))]),
    split: sum(expenses.map((e) => ({ key: e.scope === "business" ? "Negocio" : "Casa", v: e.dop }))),
    totalIncome: round2(pays.reduce((n, p) => n + p.dop, 0) + incomes.reduce((n, e) => n + e.dop, 0)),
    totalExpense: round2(expenses.reduce((n, e) => n + e.dop, 0)),
  };
  const q = (k: string, v: string) => {
    const p = new URLSearchParams({ mes: ym, rango, ...(sp.ambito ? { ambito: sp.ambito } : {}) });
    if (v) p.set(k, v);
    else p.delete(k);
    return `/finanzas/reporte?${p}`;
  };
  const pill = (on: boolean) => `rounded-md px-2.5 py-1 ${on ? "bg-accent font-medium" : "text-muted-foreground hover:bg-accent/50"}`;
  return (
    <>
      <PageHeader title="Reporte" description="A dónde se va el dinero y de dónde entra, del negocio y de la casa." actions={<MonthPicker ym={ym} base="/finanzas/reporte" extra={`&rango=${rango}${sp.ambito ? `&ambito=${sp.ambito}` : ""}`} />} />
      <div className="mb-4 flex flex-wrap gap-3 text-xs">
        <div className="flex gap-1">
          {Object.entries(RANGES).map(([k, l]) => (
            <Link key={k} href={q("rango", k)} className={pill(rango === k)}>
              {l}
            </Link>
          ))}
        </div>
        <div className="flex gap-1">
          {[
            ["", "Negocio y casa"],
            ["negocio", "Negocio"],
            ["casa", "Casa"],
          ].map(([v, l]) => (
            <Link key={v} href={q("ambito", v)} className={pill((sp.ambito ?? "") === v)}>
              {l}
            </Link>
          ))}
        </div>
      </div>
      <FinanceReport data={data} showSplit={!ambito} />
    </>
  );
}
