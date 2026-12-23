import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Payable, RecurringExpense } from "@/db/schema";
import { newId } from "@/lib/crypto";
import { todayLocal } from "@/lib/dates";
import { formatMoney } from "@/lib/billing/money";
import { raiseAlert } from "@/lib/alerts";
import { daysUntil, dueToGenerate, type Frequency } from "./recurring";

/**
 * Cuentas por pagar: facturas de proveedores cargadas a mano o escaneadas, y las cuotas que generan los gastos recurrentes.
 * Al pagarlas se crea el gasto en «Ingresos y gastos» (con NCF/ITBIS para el 606 si es del negocio).
 */

/** Crea los «por pagar» que tocan de un gasto recurrente y avanza su próxima fecha. */
export async function generateFor(r: RecurringExpense, today = todayLocal()) {
  if (!r.active) return 0;
  const { dates, nextDue } = dueToGenerate({ frequency: r.frequency as Frequency, startDate: r.startDate, nextDue: r.nextDue, endDate: r.endDate, leadDays: r.leadDays }, today);
  const d = db();
  if (dates.length) {
    const existing = await d.select({ due: schema.payables.dueDate }).from(schema.payables).where(and(eq(schema.payables.recurringId, r.id), inArray(schema.payables.dueDate, dates)));
    const fresh = dates.filter((x) => !existing.some((e) => e.due === x));
    if (fresh.length)
      await d.insert(schema.payables).values(
        fresh.map((due) => ({
          id: newId(),
          source: "recurring" as const,
          recurringId: r.id,
          description: r.description,
          category: r.category,
          amount: r.amount,
          currency: r.currency,
          scope: r.scope,
          supplierName: r.supplierName,
          supplierRnc: r.supplierRnc,
          expenseType: r.expenseType,
          projectId: r.projectId,
          accountId: r.accountId,
          dueDate: due,
          createdBy: r.createdBy,
        })),
      );
  }
  if (nextDue !== r.nextDue) await d.update(schema.recurringExpenses).set({ nextDue }).where(eq(schema.recurringExpenses.id, r.id));
  return dates.length;
}

export async function generateAllRecurring(today = todayLocal()) {
  const list = await db().select().from(schema.recurringExpenses).where(eq(schema.recurringExpenses.active, true));
  let n = 0;
  for (const r of list) n += await generateFor(r, today);
  return n;
}

/** Tarea diaria: genera las cuotas y avisa (una vez al día) de lo vencido y de lo que vence en 3 días. */
export async function payablesTick(today = todayLocal()) {
  const generated = await generateAllRecurring(today);
  const pending = await db().select().from(schema.payables).where(eq(schema.payables.status, "pending")).orderBy(asc(schema.payables.dueDate));
  const overdue = pending.filter((p) => daysUntil(p.dueDate, today) < 0);
  const soon = pending.filter((p) => {
    const n = daysUntil(p.dueDate, today);
    return n >= 0 && n <= 3;
  });
  const line = (p: Payable) => `${p.description} (${formatMoney(p.amount, p.currency)}, ${p.dueDate})`;
  if (overdue.length || soon.length)
    await raiseAlert({
      severity: overdue.length ? "warning" : "info",
      title: overdue.length ? `${overdue.length} pago${overdue.length === 1 ? "" : "s"} vencido${overdue.length === 1 ? "" : "s"}${soon.length ? ` y ${soon.length} por vencer` : ""}` : `${soon.length} pago${soon.length === 1 ? "" : "s"} por vencer en los próximos 3 días`,
      body: [...overdue, ...soon].slice(0, 6).map(line).join(" · "),
      href: "/finanzas/por-pagar",
      event: "finance.due",
      dedupeKey: `finance.due:${today}`,
    });
  return { generated, overdue: overdue.length, soon: soon.length };
}

export async function payablesView(today = todayLocal()) {
  const d = db();
  const [pending, paid, recurring, accounts] = await Promise.all([
    d.select().from(schema.payables).where(eq(schema.payables.status, "pending")).orderBy(asc(schema.payables.dueDate)),
    d.select().from(schema.payables).where(inArray(schema.payables.status, ["paid", "skipped"])).orderBy(desc(schema.payables.paidAt), desc(schema.payables.dueDate)).limit(25),
    d.select().from(schema.recurringExpenses).orderBy(desc(schema.recurringExpenses.active), asc(schema.recurringExpenses.nextDue)),
    d.select({ id: schema.financeAccounts.id, name: schema.financeAccounts.name, last4: schema.financeAccounts.last4 }).from(schema.financeAccounts),
  ]);
  const acc = new Map(accounts.map((a) => [a.id, `${a.name}${a.last4 ? ` ··${a.last4}` : ""}`]));
  const sum = (rows: Payable[], cur: "DOP" | "USD") => rows.filter((r) => r.currency === cur).reduce((t, r) => t + r.amount, 0);
  const overdue = pending.filter((p) => daysUntil(p.dueDate, today) < 0);
  const week = pending.filter((p) => {
    const n = daysUntil(p.dueDate, today);
    return n >= 0 && n <= 7;
  });
  const totals = (rows: Payable[]) => ({ DOP: sum(rows, "DOP"), USD: sum(rows, "USD"), count: rows.length });
  return { pending, paid, recurring, accountName: (id: string | null) => (id ? (acc.get(id) ?? null) : null), totals: { overdue: totals(overdue), week: totals(week), all: totals(pending) } };
}
