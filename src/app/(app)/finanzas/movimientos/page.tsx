import { DeleteForm } from "@/components/ui/confirm-delete";
import Link from "next/link";
import { asc, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { todayLocal } from "@/lib/dates";
import { formatMoney, round2 } from "@/lib/billing/money";
import { EXPENSE_CATEGORIES, EXPENSE_TYPES, INCOME_CATEGORIES, PAYMENT_METHODS, entriesBetween, monthEnd, paymentsBetween } from "@/lib/finance/data";
import { deleteEntry } from "@/lib/actions/finance";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EntryForm } from "@/components/finance/forms";
import { MonthPicker } from "@/components/finance/month-picker";

export const metadata = { title: "Movimientos" };

type Row = { key: string; date: string; description: string; category: string; amount: number; kind: "income" | "expense"; source: "factura" | "manual"; ncf: string | null; href?: string; id?: string };

export default async function MovementsPage({ searchParams }: { searchParams: Promise<{ mes?: string; tipo?: string }> }) {
  const sp = await searchParams;
  const today = todayLocal();
  const ym = sp.mes && /^\d{4}-\d{2}$/.test(sp.mes) ? sp.mes : today.slice(0, 7);
  const tipo = sp.tipo === "ingresos" ? "income" : sp.tipo === "gastos" ? "expense" : null;
  const [pays, entries, projects] = await Promise.all([
    paymentsBetween(`${ym}-01`, monthEnd(ym)),
    entriesBetween(`${ym}-01`, monthEnd(ym)),
    db().select({ id: schema.projects.id, name: schema.projects.name }).from(schema.projects).where(ne(schema.projects.status, "archived")).orderBy(asc(schema.projects.name)),
  ]);
  let rows: Row[] = [
    ...pays.map((p) => ({ key: `p${p.p.id}`, date: p.p.paidOn, description: `Cobro ${p.encf ?? `#${p.number}`} · ${p.client}`, category: "Cobros de facturas", amount: p.dop, kind: "income" as const, source: "factura" as const, ncf: p.encf, href: `/facturacion/${p.p.invoiceId}` })),
    ...entries.map((e) => ({ key: e.id, id: e.id, date: e.date, description: e.supplierName ? `${e.description} · ${e.supplierName}` : e.description, category: e.category, amount: e.dop, kind: e.kind, source: "manual" as const, ncf: e.ncf })),
  ];
  if (tipo) rows = rows.filter((r) => r.kind === tipo);
  rows.sort((a, b) => b.date.localeCompare(a.date));
  const inc = round2(rows.filter((r) => r.kind === "income").reduce((n, r) => n + r.amount, 0));
  const exp = round2(rows.filter((r) => r.kind === "expense").reduce((n, r) => n + r.amount, 0));
  const extra = tipo ? `&tipo=${sp.tipo}` : "";
  return (
    <>
      <PageHeader title="Ingresos y gastos" actions={<MonthPicker ym={ym} base="/finanzas/movimientos" extra={extra} />} />
      <div className="grid gap-4 xl:grid-cols-[1fr_26rem]">
        <Card>
          <CardHeader>
            <div className="flex gap-1 text-xs">
              {[
                ["", "Todo"],
                ["ingresos", "Ingresos"],
                ["gastos", "Gastos"],
              ].map(([v, l]) => (
                <Link key={v} href={`/finanzas/movimientos?mes=${ym}${v ? `&tipo=${v}` : ""}`} className={`rounded-md px-2.5 py-1 ${(sp.tipo ?? "") === v ? "bg-accent font-medium" : "text-muted-foreground hover:bg-accent/50"}`}>
                  {l}
                </Link>
              ))}
            </div>
            <span className="text-xs tabular-nums text-muted-foreground">
              <span className="text-success">+{formatMoney(inc)}</span> · <span className="text-destructive">−{formatMoney(exp)}</span>
            </span>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-border">
              {rows.map((r) => (
                <div key={r.key} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
                  <span className="w-20 shrink-0 text-xs text-muted-foreground tabular-nums">{r.date.slice(5).split("-").reverse().join("/")}</span>
                  <div className="min-w-0 flex-1">
                    {r.href ? (
                      <Link href={r.href} className="block truncate hover:underline">
                        {r.description}
                      </Link>
                    ) : (
                      <span className="block truncate">{r.description}</span>
                    )}
                    <span className="text-[11px] text-muted-foreground">
                      {r.category}
                      {r.ncf && ` · ${r.ncf}`}
                    </span>
                  </div>
                  {r.source === "factura" && <Badge tone="info">Factura</Badge>}
                  <span className={`w-32 text-right font-medium tabular-nums ${r.kind === "income" ? "text-success" : "text-destructive"}`}>
                    {r.kind === "income" ? "+" : "−"}
                    {formatMoney(r.amount)}
                  </span>
                  {r.id ? (
                    <DeleteForm title="Eliminar movimiento" action={deleteEntry}>
                      <input type="hidden" name="id" value={r.id} />
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-muted-foreground" aria-label="Borrar">
                        ×
                      </Button>
                    </DeleteForm>
                  ) : (
                    <span className="w-9" />
                  )}
                </div>
              ))}
              {!rows.length && <p className="p-8 text-center text-sm text-muted-foreground">Sin movimientos en este mes.</p>}
            </div>
          </CardContent>
        </Card>
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Nuevo movimiento</CardTitle>
          </CardHeader>
          <CardContent>
            <EntryForm kind={tipo ?? "expense"} incomeCats={INCOME_CATEGORIES} expenseCats={EXPENSE_CATEGORIES} types={EXPENSE_TYPES} methods={PAYMENT_METHODS} projects={projects} today={today} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
