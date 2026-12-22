import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getBillingSettings } from "@/lib/billing/settings";
import { StudioView, type StudioRow } from "@/components/billing/studio-view";

export const metadata = { title: "Estudio de facturas" };

/** Facturas con el Invoice Studio de Arc: lista, documento, envío por correo y cobros, con los datos reales. */
export default async function InvoiceStudioPage() {
  const { user } = await requireUser();
  const d = db();
  const invs = await d
    .select()
    .from(schema.invoices)
    .where(and(eq(schema.invoices.kind, "invoice"), ne(schema.invoices.status, "void")))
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
    number: inv.encf ?? String(inv.number),
    clientId: inv.clientId,
    status: inv.status,
    issueDate: inv.issueDate,
    dueDate: inv.dueDate,
    currency: inv.currency,
    exchangeRate: inv.exchangeRate,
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
      rows={rows}
      clients={clients.filter((c) => usedClients.has(c.id) || clients.length <= 40).map((c) => ({ id: c.id, name: c.name, contact: c.contactName ?? c.name, email: c.email ?? "", address: c.address ?? "", rnc: c.rnc }))}
      studio={{ name: s.nombreComercial || s.razonSocial || "Mi negocio", email: s.correo, address: [s.direccion, [s.municipio, s.provincia].filter(Boolean).join(", ")], bank: s.paymentInfo.split("\n")[0] ?? "" }}
      viewer={{ name: user.name, email: user.email, avatar: user.image ?? undefined }}
    />
  );
}
