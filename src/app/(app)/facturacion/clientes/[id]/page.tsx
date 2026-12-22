import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { Plus } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { formatMoney } from "@/lib/billing/money";
import { isOverdue } from "@/lib/billing/queries";
import { todayLocal } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ClientForm } from "@/components/billing/client-form";
import { EcfBadge, InvoiceStatusBadge } from "@/components/billing/badges";
import { formatDate } from "@/lib/utils";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await requirePermission("billing.view"))) return <Forbidden what="Facturación" />;
  await requireUser();
  const id = (await params).id;
  const d = db();
  const [c] = await d.select().from(schema.clients).where(eq(schema.clients.id, id)).limit(1);
  if (!c) notFound();
  const [invoices, projects] = await Promise.all([
    d.select().from(schema.invoices).where(eq(schema.invoices.clientId, id)).orderBy(desc(schema.invoices.issueDate)),
    d.select().from(schema.projects).where(eq(schema.projects.clientId, id)),
  ]);
  const today = todayLocal();
  return (
    <>
      <PageHeader
        title={c.name}
        description={c.rnc ? `RNC/Cédula ${c.rnc}` : undefined}
        actions={
          <>
            {c.email && (
              <Button asChild variant="outline">
                <Link href={`/correo?q=${encodeURIComponent(c.email)}`}>Correos</Link>
              </Button>
            )}
            <Button asChild>
              <Link href={`/facturacion/nueva?cliente=${c.id}`}>
                <Plus /> Factura
              </Link>
            </Button>
          </>
        }
      />
      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Facturas y cotizaciones</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-1">
            {invoices.map((i) => (
              <Link key={i.id} href={`/facturacion/${i.id}`} className="flex items-center gap-3 rounded-md px-1 py-1.5 text-[13px] hover:bg-accent/40">
                <span className="w-32 font-mono text-xs text-muted-foreground">{i.encf ?? `#${i.number}`}</span>
                <span className="text-xs text-muted-foreground">{formatDate(i.issueDate)}</span>
                <span className="flex gap-1">
                  <InvoiceStatusBadge status={i.status} kind={i.kind} overdue={isOverdue(i, today)} />
                  <EcfBadge status={i.ecfStatus} />
                </span>
                <span className="ml-auto tabular-nums">{formatMoney(i.total, i.currency)}</span>
              </Link>
            ))}
            {!invoices.length && <p className="text-xs text-muted-foreground">Todavía nada.</p>}
          </CardContent>
        </Card>
        {projects.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Proyectos</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {projects.map((p) => (
                <Link key={p.id} href={`/proyectos/${p.slug}`} className="flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs hover:bg-accent">
                  <span className="size-2 rounded-full" style={{ background: p.color }} /> {p.name}
                </Link>
              ))}
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader>
            <CardTitle>Datos del cliente</CardTitle>
          </CardHeader>
          <CardContent>
            <ClientForm client={c} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
