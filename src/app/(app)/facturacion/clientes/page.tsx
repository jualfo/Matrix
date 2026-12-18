import Link from "next/link";
import { ne, sql } from "drizzle-orm";
import { Plus, Users } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { clientList } from "@/lib/billing/queries";
import { formatMoney } from "@/lib/billing/money";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty";
import { rncSyncInfo } from "@/lib/dgii/rnc";
import { refreshDgiiRnc } from "@/lib/actions/billing";
import { timeAgo } from "@/lib/utils";

export const metadata = { title: "Clientes" };

export default async function ClientsPage() {
  await requireUser();
  const [clients, balances, rnc] = await Promise.all([
    clientList(),
    db()
      .select({
        clientId: schema.invoices.clientId,
        owed: sql<number>`SUM(CASE WHEN ${schema.invoices.status} = 'issued' THEN (${schema.invoices.total} - ${schema.invoices.itbisWithheld} - ${schema.invoices.isrWithheld} - ${schema.invoices.amountPaid}) * ${schema.invoices.exchangeRate} ELSE 0 END)`,
      })
      .from(schema.invoices)
      .where(ne(schema.invoices.kind, "quote"))
      .groupBy(schema.invoices.clientId),
    rncSyncInfo(),
  ]);
  const owed = new Map(balances.map((b) => [b.clientId, Number(b.owed ?? 0)]));
  return (
    <>
      <PageHeader
        title="Clientes"
        description={rnc ? `Padrón DGII: ${rnc.rows.toLocaleString("es-DO")} contribuyentes, actualizado ${timeAgo(new Date(rnc.at))}` : "Padrón DGII sin descargar todavía"}
        actions={
          <>
          <form action={refreshDgiiRnc}>
            <Button variant="outline" title="Descarga de nuevo el listado de RNC de la DGII (tarda 1–2 minutos)">
              Actualizar padrón DGII
            </Button>
          </form>
          <Button asChild>
            <Link href="/facturacion/clientes/nuevo">
              <Plus /> Cliente
            </Link>
          </Button>
          </>
        }
      />
      {clients.length === 0 ? (
        <EmptyState icon={Users} title="Sin clientes" />
      ) : (
        <Card className="divide-y divide-border">
          {clients.map((c) => (
            <Link key={c.id} href={`/facturacion/clientes/${c.id}`} className="flex items-center gap-3 p-3 hover:bg-accent/40">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium">{c.name}</p>
                <p className="text-xs text-muted-foreground">{[c.rnc, c.email].filter(Boolean).join(" · ") || "—"}</p>
              </div>
              {c.withholds && <Badge>Retiene</Badge>}
              <span className="w-32 text-right text-[13px] tabular-nums">{(owed.get(c.id) ?? 0) > 0 ? formatMoney(owed.get(c.id)!) : ""}</span>
            </Link>
          ))}
        </Card>
      )}
    </>
  );
}
