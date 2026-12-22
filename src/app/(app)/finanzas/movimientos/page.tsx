import { DeleteForm } from "@/components/ui/confirm-delete";
import Link from "next/link";
import { todayLocal } from "@/lib/dates";
import { formatMoney, round2 } from "@/lib/billing/money";
import { entriesBetween, entryFormOptions, monthEnd, paymentsBetween } from "@/lib/finance/data";
import { deleteEntry } from "@/lib/actions/finance";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EntryForm } from "@/components/finance/forms";
import { MonthPicker } from "@/components/finance/month-picker";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Movimientos" };

type Row = { key: string; date: string; description: string; category: string; amount: number; kind: "income" | "expense"; source: "factura" | "manual"; ncf: string | null; href?: string; id?: string; scope: "business" | "personal"; person?: string | null };

export default async function MovementsPage({ searchParams }: { searchParams: Promise<{ mes?: string; tipo?: string; ambito?: string }> }) {
  if (!(await requirePermission("billing.view"))) return <Forbidden what="Finanzas" />;
  const sp = await searchParams;
  const today = todayLocal();
  const ym = sp.mes && /^\d{4}-\d{2}$/.test(sp.mes) ? sp.mes : today.slice(0, 7);
  const tipo = sp.tipo === "ingresos" ? "income" : sp.tipo === "gastos" ? "expense" : null;
  const ambito = sp.ambito === "negocio" ? "business" : sp.ambito === "casa" ? "personal" : null;
  const [pays, entries, opts] = await Promise.all([paymentsBetween(`${ym}-01`, monthEnd(ym)), entriesBetween(`${ym}-01`, monthEnd(ym)), entryFormOptions()]);
  let rows: Row[] = [
    ...pays.map((p) => ({ key: `p${p.p.id}`, date: p.p.paidOn, description: `Cobro ${p.encf ?? `#${p.number}`} · ${p.client}`, category: "Cobros de facturas", amount: p.dop, kind: "income" as const, source: "factura" as const, ncf: p.encf, href: `/facturacion/${p.p.invoiceId}`, scope: "business" as const })),
    ...entries.map((e) => ({ key: e.id, id: e.id, date: e.date, description: e.supplierName ? `${e.description} · ${e.supplierName}` : e.description, category: e.category, amount: e.dop, kind: e.kind, source: "manual" as const, ncf: e.ncf, scope: e.scope, person: e.person })),
  ];
  if (tipo) rows = rows.filter((r) => r.kind === tipo);
  if (ambito) rows = rows.filter((r) => r.scope === ambito);
  rows.sort((a, b) => b.date.localeCompare(a.date));
  const inc = round2(rows.filter((r) => r.kind === "income").reduce((n, r) => n + r.amount, 0));
  const exp = round2(rows.filter((r) => r.kind === "expense").reduce((n, r) => n + r.amount, 0));
  const extra = `${tipo ? `&tipo=${sp.tipo}` : ""}${ambito ? `&ambito=${sp.ambito}` : ""}`;
  const link = (k: "tipo" | "ambito", v: string) => {
    const q = new URLSearchParams({ mes: ym, ...(sp.tipo ? { tipo: sp.tipo } : {}), ...(sp.ambito ? { ambito: sp.ambito } : {}) });
    if (v) q.set(k, v);
    else q.delete(k);
    return `/finanzas/movimientos?${q}`;
  };
  return (
    <>
      <PageHeader title="Ingresos y gastos" actions={<MonthPicker ym={ym} base="/finanzas/movimientos" extra={extra} />} />
      <div className="grid gap-4 xl:grid-cols-[1fr_26rem]">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
              <div className="flex gap-1">
                {[
                  ["", "Todo"],
                  ["ingresos", "Ingresos"],
                  ["gastos", "Gastos"],
                ].map(([v, l]) => (
                  <Link key={v} href={link("tipo", v)} className={`rounded-md px-2.5 py-1 ${(sp.tipo ?? "") === v ? "bg-accent font-medium" : "text-muted-foreground hover:bg-accent/50"}`}>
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
                  <Link key={v} href={link("ambito", v)} className={`rounded-md px-2.5 py-1 ${(sp.ambito ?? "") === v ? "bg-accent font-medium" : "text-muted-foreground hover:bg-accent/50"}`}>
                    {l}
                  </Link>
                ))}
              </div>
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
                      {r.person && ` · ${r.person}`}
                      {r.ncf && ` · ${r.ncf}`}
                    </span>
                  </div>
                  {r.source === "factura" && <Badge tone="info">Factura</Badge>}
                  {r.scope === "personal" && <Badge>Casa</Badge>}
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
            <Button asChild size="sm" variant="outline">
              <Link href="/finanzas/escanear">Desde factura o recibo</Link>
            </Button>
          </CardHeader>
          <CardContent>
            <EntryForm kind={tipo ?? "expense"} scope={ambito ?? "business"} {...opts} today={today} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
