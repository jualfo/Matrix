import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getBillingSettings } from "@/lib/billing/settings";
import { StudioView, type StudioRow } from "@/components/billing/studio-view";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Estudio de facturas" };

/** Facturas con el Invoice Studio de Arc: lista, documento, envío por correo y cobros, con los datos reales. */
export default async function InvoiceStudioPage({ searchParams }: { searchParams: Promise<{ tipo?: string; doc?: string }> }) {
  if (!(await requirePermission("billing.view"))) return <Forbidden what="Facturación" />;
  const { user } = await requireUser();
  const sp = await searchParams;
  const kind = sp.tipo === "cotizaciones" ? "quote" : "invoice";
  const d = db();
  const counts = await d
    .select({ kind: schema.invoices.kind, n: sql<number>`count(*)` })
    .from(schema.invoices)
    .where(ne(schema.invoices.status, "void"))
    .groupBy(schema.invoices.kind);
  const invs = await d
    .select()
    .from(schema.invoices)
    .where(and(eq(schema.invoices.kind, kind), ne(schema.invoices.status, "void")))
    .orderBy(desc(schema.invoices.issueDate))
    .limit(200);
  const ids = invs.map((i) => i.id);
  const [lines, pays, clients, s] = await Promise.all([
    ids.length ? d.select().from(schema.invoiceLines).where(inArray(schema.invoiceLines.invoiceId, ids)).orderBy(asc(schema.invoiceLines.position)) : Promise.resolve([]),
    ids.length ? d.select().from(schema.payments).where(inArray(schema.payments.invoiceId, ids)).orderBy(desc(schema.payments.paidOn)) : Promise.resolve([]),
    d.select().from(schema.clients).orderBy(asc(schema.clients.name)),
    getBillingSettings(),
  ]);
  const rows: StudioRow[] = invs.map((inv) => ({
    id: inv.id,
    kind: inv.kind,
    hasEcf: !!inv.encf,
    number: inv.encf ?? (inv.kind === "quote" ? `COT-${inv.number}` : String(inv.number)),
    clientId: inv.clientId,
    status: inv.status,
    issueDate: inv.issueDate,
    dueDate: inv.dueDate,
    currency: inv.currency,
    exchangeRate: inv.exchangeRate,
    exchangeRateDate: inv.exchangeRateDate,
    ecfType: inv.ecfType,
    notes: inv.notes,
    terms: inv.terms,
    paymentInfo: inv.paymentInfo,
    reminders: inv.reminders,
    subtotal: inv.subtotal,
    itbisTotal: inv.itbisTotal,
    withheld: inv.itbisWithheld + inv.isrWithheld,
    total: inv.total,
    amountPaid: inv.amountPaid,
    sentAt: inv.sentAt?.toISOString() ?? null,
    projectId: inv.projectId,
    lines: lines.filter((l) => l.invoiceId === inv.id).map((l) => ({ id: l.id, description: l.description, kind: l.kind, quantity: l.quantity, unitPrice: l.unitPrice, discount: l.discount, itbisRate: l.itbisRate })),
    payments: pays.filter((p) => p.invoiceId === inv.id).map((p) => ({ id: p.id, amount: p.amount, paidOn: p.paidOn, method: p.method })),
  }));
  const usedClients = new Set(invs.map((i) => i.clientId));
  return (
    <StudioView
      kind={kind}
      focus={sp.doc}
      counts={{ invoice: Number(counts.find((c) => c.kind === "invoice")?.n ?? 0), quote: Number(counts.find((c) => c.kind === "quote")?.n ?? 0) }}
      rows={rows}
      clients={clients.filter((c) => usedClients.has(c.id) || clients.length <= 40).map((c) => ({ id: c.id, name: c.name, contact: c.contactName ?? c.name, email: c.email ?? "", address: c.address ?? "", rnc: c.rnc }))}
      studio={{ name: s.nombreComercial || s.razonSocial || "Mi negocio", email: s.correo, address: [s.direccion, [s.municipio, s.provincia].filter(Boolean).join(", ")], bank: s.paymentInfo.split("\n")[0] ?? "" }}
      viewer={{ name: user.name, email: user.email, avatar: user.image ?? undefined }}
    />
  );
}
