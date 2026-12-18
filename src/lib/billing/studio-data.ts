import "server-only";
import { and, asc, eq, isNotNull, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { clientList } from "./queries";
import { emitterReady, getBillingSettings } from "./settings";

export async function studioData() {
  const d = db();
  const [clients, projects, refs, s, seqs] = await Promise.all([
    clientList(),
    d.select({ id: schema.projects.id, name: schema.projects.name }).from(schema.projects).where(ne(schema.projects.status, "archived")).orderBy(asc(schema.projects.name)),
    d
      .select({ id: schema.invoices.id, encf: schema.invoices.encf, issueDate: schema.invoices.issueDate, total: schema.invoices.total, client: schema.clients.name })
      .from(schema.invoices)
      .innerJoin(schema.clients, eq(schema.invoices.clientId, schema.clients.id))
      .where(and(isNotNull(schema.invoices.encf), eq(schema.invoices.kind, "invoice"))),
    getBillingSettings(),
    d.select({ id: schema.ecfSequences.id }).from(schema.ecfSequences).where(eq(schema.ecfSequences.active, true)).limit(1),
  ]);
  return {
    clients: clients.map((c) => ({ id: c.id, name: c.name, rnc: c.rnc, currency: c.currency, withholds: c.withholds, kind: c.kind })),
    projects,
    references: refs.map((r) => ({ id: r.id, label: `${r.encf} · ${r.client} · ${r.issueDate}` })),
    settings: s,
    ecfReady: emitterReady(s) && !!s.certificate && seqs.length > 0,
  };
}
