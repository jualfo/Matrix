import Link from "next/link";
import { CalendarClock, ExternalLink, Repeat } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty";
import { todayLocal } from "@/lib/dates";
import { formatMoney } from "@/lib/billing/money";
import { entryFormOptions } from "@/lib/finance/data";
import { payablesView } from "@/lib/finance/payables";
import { bcrdRate } from "@/lib/billing/fx";
import { daysUntil, dueLabel, FREQUENCY_LABEL, type Frequency } from "@/lib/finance/recurring";
import { PayableDialog, PendingActions, RecurringActions, RecurringDialog, SourceBadge, UndoPaid, type PayableRow, type PayOpts, type RecurringRow } from "@/components/finance/payables";

export const metadata = { title: "Por pagar" };

const short = (d: string) => new Intl.DateTimeFormat("es-DO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
const both = (t: { DOP: number; USD: number }) => [t.DOP || !t.USD ? formatMoney(t.DOP) : "", t.USD ? formatMoney(t.USD, "USD") : ""].filter(Boolean).join(" + ");

export default async function PayablesPage() {
  if (!(await requirePermission("billing.view"))) return <Forbidden what="Finanzas" />;
  const today = todayLocal();
  const [opts, v, fx] = await Promise.all([entryFormOptions(), payablesView(today), bcrdRate(today)]);
  const o: PayOpts = { expenseCats: opts.expenseCats, homeExpenseCats: opts.homeExpenseCats, types: opts.types, methods: opts.methods, projects: opts.projects, accounts: opts.accounts, today, usdRate: fx?.sell ?? null };
  const row = (p: (typeof v.pending)[number]): PayableRow => {
    const n = daysUntil(p.dueDate, today);
    return {
      id: p.id,
      source: p.source,
      description: p.description,
      category: p.category,
      amount: p.amount,
      amountLabel: formatMoney(p.amount, p.currency),
      currency: p.currency,
      scope: p.scope,
      supplierName: p.supplierName,
      supplierRnc: p.supplierRnc,
      ncf: p.ncf,
      itbis: p.itbis,
      expenseType: p.expenseType,
      projectId: p.projectId,
      accountId: p.accountId,
      accountName: v.accountName(p.accountId),
      issueDate: p.issueDate,
      dueDate: p.dueDate,
      dueLabel: dueLabel(p.dueDate, today),
      dueTone: n < 0 ? "danger" : n <= 3 ? "warning" : "neutral",
      status: p.status,
      paidAt: p.paidAt,
      receiptFileId: p.receiptFileId,
      notes: p.notes,
    };
  };
  const pending = v.pending.map(row);
  const paid = v.paid.map(row);
  const recurring: RecurringRow[] = v.recurring.map((r) => ({
    id: r.id,
    description: r.description,
    category: r.category,
    amount: r.amount,
    amountLabel: formatMoney(r.amount, r.currency),
    currency: r.currency,
    scope: r.scope,
    supplierName: r.supplierName,
    supplierRnc: r.supplierRnc,
    expenseType: r.expenseType,
    projectId: r.projectId,
    accountId: r.accountId,
    accountName: v.accountName(r.accountId),
    frequency: r.frequency as Frequency,
    frequencyLabel: FREQUENCY_LABEL[r.frequency as Frequency],
    startDate: r.startDate,
    nextDue: r.nextDue,
    endDate: r.endDate,
    leadDays: r.leadDays,
    active: r.active,
    notes: r.notes,
  }));

  return (
    <>
      <PageHeader
        title="Por pagar"
        description="Facturas de proveedores y gastos recurrentes pendientes. Al marcarlos pagados se registran como gasto."
        actions={
          <div className="flex flex-wrap gap-2">
            <RecurringDialog o={o} />
            <PayableDialog o={o} />
          </div>
        }
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {[
          ["Vencido", v.totals.overdue, "text-destructive"],
          ["Vence en 7 días", v.totals.week, "text-warning"],
          ["Todo lo pendiente", v.totals.all, ""],
        ].map(([label, t, tone]) => {
          const tt = t as { DOP: number; USD: number; count: number };
          return (
            <Card key={label as string} className="p-4">
              <p className="text-xs text-muted-foreground">
                {label as string} · {tt.count}
              </p>
              <p className={`mt-1 text-lg font-semibold tabular-nums ${tone as string}`}>{both(tt)}</p>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_24rem]">
        <div className="grid content-start gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Pendientes</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {pending.length === 0 ? (
                <EmptyState icon={CalendarClock} title="Nada por pagar" description="Carga una factura o crea un gasto recurrente." />
              ) : (
                <ul className="divide-y divide-border">
                  {pending.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-[13px]">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 font-medium">
                          <span className="truncate">{p.description}</span>
                          <SourceBadge source={p.source} />
                          {p.scope === "personal" && <Badge tone="neutral">Casa</Badge>}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {[p.supplierName, p.category, p.ncf, p.accountName && `con ${p.accountName}`].filter(Boolean).join(" · ")}
                          {p.receiptFileId && (
                            <a href={`/api/archivos/${p.receiptFileId}`} target="_blank" rel="noreferrer" className="ml-2 inline-flex items-center gap-1 underline">
                              Factura <ExternalLink className="size-3" />
                            </a>
                          )}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold tabular-nums">{p.amountLabel}</p>
                        <p className="text-xs">
                          <Badge tone={p.dueTone}>{p.dueLabel}</Badge> <span className="text-muted-foreground">{short(p.dueDate)}</span>
                        </p>
                      </div>
                      <PendingActions o={o} row={p} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Pagadas y saltadas recientes</CardTitle>
              <Link href="/finanzas/movimientos?tipo=gastos" className="text-xs text-muted-foreground underline">
                Ver gastos
              </Link>
            </CardHeader>
            <CardContent className="p-0">
              {paid.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-muted-foreground">Aún no has marcado ninguna.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {paid.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-[13px]">
                      <span className="min-w-0 flex-1 truncate">
                        {p.description} <span className="text-xs text-muted-foreground">· vencía {short(p.dueDate)}</span>
                      </span>
                      <span className="tabular-nums">{p.amountLabel}</span>
                      <Badge tone={p.status === "paid" ? "success" : "neutral"}>{p.status === "paid" ? `Pagada ${p.paidAt ? short(p.paidAt) : ""}` : "Saltada"}</Badge>
                      <UndoPaid id={p.id} label={p.status === "paid" ? "Deshacer" : "Reactivar"} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="content-start">
          <CardHeader>
            <CardTitle>Gastos recurrentes</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {recurring.length === 0 ? (
              <EmptyState icon={Repeat} title="Sin gastos recurrentes" description="Alquiler, hosting, internet… se generan solos en «Por pagar»." />
            ) : (
              <ul className="divide-y divide-border">
                {recurring.map((r) => (
                  <li key={r.id} className={`grid gap-1 px-4 py-3 text-[13px] ${r.active ? "" : "opacity-60"}`}>
                    <div className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate font-medium">{r.description}</span>
                      <span className="font-semibold tabular-nums">{r.amountLabel}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <p className="min-w-0 flex-1 text-xs text-muted-foreground">
                        {r.frequencyLabel} · {r.active ? `próximo ${short(r.nextDue)}` : "en pausa"}
                        {r.endDate ? ` · hasta ${short(r.endDate)}` : ""}
                        {r.accountName ? ` · ${r.accountName}` : ""}
                      </p>
                      <RecurringActions o={o} row={r} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
