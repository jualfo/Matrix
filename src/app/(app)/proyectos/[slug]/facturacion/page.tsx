import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { Plus } from "lucide-react";
import { db, schema } from "@/db";
import { getProjectBySlug } from "@/lib/queries";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { Forbidden } from "@/components/forbidden";
import { formatMoney, round2 } from "@/lib/billing/money";
import { isOverdue } from "@/lib/billing/queries";
import { todayLocal } from "@/lib/dates";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EcfBadge, InvoiceStatusBadge } from "@/components/billing/badges";
import { formatDate } from "@/lib/utils";

export default async function ProjectBilling({ params }: { params: Promise<{ slug: string }> }) {
  const { user } = await requireUser();
  if (!can(user.role, "billing.view")) return <Forbidden what="la facturación" />;
  const p = await getProjectBySlug((await params).slug);
  const rows = await db()
    .select({ inv: schema.invoices, client: schema.clients.name })
    .from(schema.invoices)
    .innerJoin(schema.clients, eq(schema.invoices.clientId, schema.clients.id))
    .where(eq(schema.invoices.projectId, p.id))
    .orderBy(desc(schema.invoices.issueDate));
  const today = todayLocal();
  const fx = (n: number, i: { currency: string; exchangeRate: number }) => (i.currency === "USD" ? n * i.exchangeRate : n);
  const real = rows.filter((r) => r.inv.kind === "invoice" && r.inv.status !== "draft" && r.inv.status !== "void");
  const billed = round2(real.reduce((n, r) => n + fx(r.inv.total, r.inv), 0));
  const paid = round2(real.reduce((n, r) => n + fx(r.inv.amountPaid, r.inv), 0));
  const owed = round2(real.filter((r) => r.inv.status === "issued").reduce((n, r) => n + fx(r.inv.total - r.inv.itbisWithheld - r.inv.isrWithheld - r.inv.amountPaid, r.inv), 0));
  const q = new URLSearchParams({ proyecto: p.id, ...(p.clientId ? { cliente: p.clientId } : {}) });
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-3 gap-3">
        {[
          ["Facturado", billed],
          ["Cobrado", paid],
          ["Por cobrar", owed],
        ].map(([l, v]) => (
          <Card key={l as string} className="p-4">
            <p className="text-xs text-muted-foreground">{l}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">{formatMoney(v as number)}</p>
          </Card>
        ))}
      </div>
      <div className="flex gap-2">
        <Button asChild>
          <Link href={`/facturacion/nueva?${q}`}>
            <Plus /> Factura
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={`/facturacion/nueva?${q}&tipo=quote`}>Cotización</Link>
        </Button>
      </div>
      <Card>
        <CardContent className="grid gap-1 pt-4">
          {rows.map(({ inv, client }) => (
            <Link key={inv.id} href={`/facturacion/${inv.id}`} className="flex items-center gap-3 rounded-md px-1 py-1.5 text-[13px] hover:bg-accent/40">
              <span className="w-32 font-mono text-xs text-muted-foreground">{inv.encf ?? `#${inv.number}`}</span>
              <span className="min-w-0 flex-1 truncate">{client}</span>
              <span className="text-xs text-muted-foreground">{formatDate(inv.issueDate)}</span>
              <InvoiceStatusBadge status={inv.status} kind={inv.kind} overdue={isOverdue(inv, today)} />
              <EcfBadge status={inv.ecfStatus} />
              <span className="w-28 text-right tabular-nums">{formatMoney(inv.total, inv.currency)}</span>
            </Link>
          ))}
          {!rows.length && <p className="py-6 text-center text-xs text-muted-foreground">Sin facturas para este proyecto.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
