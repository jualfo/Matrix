import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { apiCaller } from "@/lib/dev/api-auth";
import { round2 } from "@/lib/billing/money";

/** Facturas por cobrar. */
export async function GET(req: Request) {
  const c = await apiCaller(req);
  if (c instanceof NextResponse) return c;
  const rows = await db()
    .select({ i: schema.invoices, client: schema.clients.name })
    .from(schema.invoices)
    .innerJoin(schema.clients, eq(schema.invoices.clientId, schema.clients.id))
    .where(and(eq(schema.invoices.status, "issued"), eq(schema.invoices.kind, "invoice")));
  return NextResponse.json(
    rows
      .filter(({ i }) => !c.projectId || i.projectId === c.projectId)
      .map(({ i, client }) => ({ number: i.encf ?? i.number, client, issueDate: i.issueDate, dueDate: i.dueDate, currency: i.currency, total: i.total, pending: round2(i.total - i.itbisWithheld - i.isrWithheld - i.amountPaid), ecfStatus: i.ecfStatus })),
  );
}
