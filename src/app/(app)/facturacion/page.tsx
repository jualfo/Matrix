import Link from "next/link";
import { and, desc, eq, gte, lte, ne, type SQL } from "drizzle-orm";
import { FileText, Plus } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { formatMoney, round2 } from "@/lib/billing/money";
import { isOverdue } from "@/lib/billing/queries";
import { todayLocal } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty";
import { EcfBadge, InvoiceStatusBadge } from "@/components/billing/badges";
import { formatDate } from "@/lib/utils";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Facturación" };

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ tipo?: string; estado?: string; cliente?: string }> }) {
  if (!(await requirePermission("billing.view"))) return <Forbidden what="Facturación" />;
  await requireUser();
  const sp = await searchParams;
  const today = todayLocal();
  const kind = sp.tipo === "quote" ? "quote" : "invoice";
  const conds: SQL[] = [eq(schema.invoices.kind, kind)];
  if (sp.estado === "pendiente") conds.push(eq(schema.invoices.status, "issued"));
  if (sp.cliente) conds.push(eq(schema.invoices.clientId, sp.cliente));
  const d = db();
  const monthStart = `${today.slice(0, 7)}-01`;
  const [rows, month] = await Promise.all([
    d
      .select({ inv: schema.invoices, client: schema.clients.name })
      .from(schema.invoices)
      .innerJoin(schema.clients, eq(schema.invoices.clientId, schema.clients.id))
      .where(and(...conds))
      .orderBy(desc(schema.invoices.issueDate), desc(schema.invoices.number))
      .limit(300),
    d
      .select()
      .from(schema.invoices)
      .where(and(eq(schema.invoices.kind, "invoice"), ne(schema.invoices.status, "draft"), ne(schema.invoices.status, "void"), gte(schema.invoices.issueDate, monthStart), lte(schema.invoices.issueDate, today))),
  ]);
  const toDop = (n: number, i: { currency: string; exchangeRate: number }) => (i.currency === "USD" ? n * i.exchangeRate : n);
  const open = rows.filter((r) => r.inv.status === "issued");
  const receivable = round2(open.reduce((n, r) => n + toDop(r.inv.total - r.inv.itbisWithheld - r.inv.isrWithheld - r.inv.amountPaid, r.inv), 0));
  const overdue = round2(open.filter((r) => isOverdue(r.inv, today)).reduce((n, r) => n + toDop(r.inv.total - r.inv.itbisWithheld - r.inv.isrWithheld - r.inv.amountPaid, r.inv), 0));
  const billedMonth = round2(month.reduce((n, i) => n + toDop(i.total, i), 0));
  const itbisMonth = round2(month.reduce((n, i) => n + toDop(i.itbisTotal - i.itbisWithheld, i), 0));
  const stats = [
    { label: "Por cobrar", value: formatMoney(receivable) },
    { label: "Vencido", value: formatMoney(overdue), danger: overdue > 0 },
    { label: "Facturado este mes", value: formatMoney(billedMonth) },
    { label: "ITBIS a declarar (IT-1)", value: formatMoney(itbisMonth), hint: "ITBIS facturado este mes menos el retenido por clientes" },
  ];
  return (
    <>
      <PageHeader
        title={kind === "quote" ? "Cotizaciones" : sp.estado === "pendiente" ? "Por cobrar" : "Facturas"}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/facturacion/nueva?tipo=quote">Cotización</Link>
            </Button>
            <Button asChild>
              <Link href="/facturacion/nueva">
                <Plus /> Factura
              </Link>
            </Button>
          </>
        }
      />
      {kind === "invoice" && (
        <div className="mb-4 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
          {stats.map((s) => (
            <Card key={s.label} className="@container min-w-0 p-3 sm:p-4" title={s.hint}>
              <p className="text-[11px] leading-tight text-muted-foreground sm:text-xs">{s.label}</p>
              <p className={`mt-1.5 text-[clamp(0.8rem,9.5cqi,1.125rem)] font-semibold leading-tight tabular-nums whitespace-nowrap sm:mt-2 ${s.danger ? "text-destructive" : ""}`}>{s.value}</p>
            </Card>
          ))}
        </div>
      )}
      {rows.length === 0 ? (
        <EmptyState icon={FileText} title="Nada por aquí" description="Crea tu primera factura o cotización." />
      ) : (
        <Card className="divide-y divide-border">
          {rows.map(({ inv, client }) => (
            <Link key={inv.id} href={`/facturacion/${inv.id}`} className="block p-3 hover:bg-accent/40 md:grid md:grid-cols-[8.5rem_1fr_11rem_8rem_9rem] md:items-center md:gap-3">
              {/* Móvil: cliente y total arriba; comprobante, fechas y estado debajo */}
              <div className="flex items-start gap-3 md:hidden">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium">{client}</p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">{inv.encf ?? `#${String(inv.number).padStart(5, "0")}`}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[13px] font-semibold tabular-nums whitespace-nowrap">{formatMoney(inv.total, inv.currency)}</p>
                  {inv.amountPaid > 0 && inv.status !== "paid" && <p className="text-[11px] tabular-nums whitespace-nowrap text-muted-foreground">Pagado {formatMoney(inv.amountPaid, inv.currency)}</p>}
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 md:hidden">
                <InvoiceStatusBadge status={inv.status} kind={inv.kind} overdue={isOverdue(inv, today)} />
                <EcfBadge status={inv.ecfStatus} />
                <span className="ml-auto text-[11px] text-muted-foreground whitespace-nowrap">
                  {formatDate(inv.issueDate)}
                  {inv.dueDate && ` · vence ${formatDate(inv.dueDate)}`}
                </span>
              </div>
              {/* Escritorio */}
              <span className="hidden truncate font-mono text-xs text-muted-foreground md:block">{inv.encf ?? `#${String(inv.number).padStart(5, "0")}`}</span>
              <div className="hidden min-w-0 md:block">
                <p className="truncate text-[13px] font-medium">{client}</p>
                <p className="text-[11px] text-muted-foreground">
                  {formatDate(inv.issueDate)}
                  {inv.dueDate && ` · vence ${formatDate(inv.dueDate)}`}
                </p>
              </div>
              <span className="hidden flex-wrap gap-1 md:flex">
                <InvoiceStatusBadge status={inv.status} kind={inv.kind} overdue={isOverdue(inv, today)} />
                <EcfBadge status={inv.ecfStatus} />
              </span>
              <span className="hidden text-right text-xs text-muted-foreground md:block">{inv.amountPaid > 0 && inv.status !== "paid" ? `Pagado ${formatMoney(inv.amountPaid, inv.currency)}` : ""}</span>
              <span className="hidden text-right text-[13px] font-medium tabular-nums whitespace-nowrap md:block">{formatMoney(inv.total, inv.currency)}</span>
            </Link>
          ))}
        </Card>
      )}
    </>
  );
}
