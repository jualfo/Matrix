import "server-only";
import { asc, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";

export async function nextInvoiceNumber(kind: "invoice" | "quote") {
  const [r] = await db()
    .select({ n: sql<number>`COALESCE(MAX(${schema.invoices.number}), 0)` })
    .from(schema.invoices)
    .where(eq(schema.invoices.kind, kind));
  return Number(r?.n ?? 0) + 1;
}

export async function invoiceWithLines(id: string) {
  const d = db();
  const [inv] = await d.select().from(schema.invoices).where(eq(schema.invoices.id, id)).limit(1);
  if (!inv) return null;
  const [lines, [client], payments] = await Promise.all([
    d.select().from(schema.invoiceLines).where(eq(schema.invoiceLines.invoiceId, id)).orderBy(asc(schema.invoiceLines.position)),
    d.select().from(schema.clients).where(eq(schema.clients.id, inv.clientId)).limit(1),
    d.select().from(schema.payments).where(eq(schema.payments.invoiceId, id)).orderBy(desc(schema.payments.paidOn)),
  ]);
  return { inv, lines, client, payments };
}

export async function clientList() {
  return db().select().from(schema.clients).orderBy(asc(schema.clients.name));
}

/** "Vencida" se calcula: emitida, con saldo y fecha de vencimiento pasada. */
export function isOverdue(inv: { status: string; dueDate: string | null; kind: string }, today: string) {
  return inv.kind === "invoice" && inv.status === "issued" && !!inv.dueDate && inv.dueDate < today;
}
