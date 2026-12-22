import "server-only";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { round2 } from "@/lib/billing/money";
import { accountBalances, entriesBetween, monthEnd, paymentsBetween } from "@/lib/finance/data";

export type HomeScope = "negocio" | "casa" | "todo";

const prevMonth = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
};

/** Ingresos y egresos de un mes según el ámbito. Los cobros de facturas cuentan como ingreso del negocio. */
async function monthTotals(ym: string, scope: HomeScope, upTo?: string) {
  const from = `${ym}-01`;
  const to = upTo ?? monthEnd(ym);
  const [pays, entries] = await Promise.all([scope === "casa" ? Promise.resolve([]) : paymentsBetween(from, to), entriesBetween(from, to)]);
  const want = (s: "business" | "personal") => scope === "todo" || (scope === "negocio" ? s === "business" : s === "personal");
  let income = pays.reduce((n, p) => n + p.dop, 0);
  let expense = 0;
  const byCat = new Map<string, number>();
  for (const e of entries) {
    if (!want(e.scope)) continue;
    if (e.kind === "income") income += e.dop;
    else {
      expense += e.dop;
      byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.dop);
    }
  }
  const topCats = [...byCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name, amount]) => ({ name, amount: round2(amount) }));
  return { income: round2(income), expense: round2(expense), topCats };
}

export async function homeData(today: string, scope: HomeScope) {
  const d = db();
  const ym = today.slice(0, 7);
  const prev = prevMonth(ym);
  // El mes pasado se compara hasta el mismo día, para que la comparación sea justa.
  const sameDayPrev = `${prev}-${String(Math.min(Number(today.slice(8, 10)), Number(monthEnd(prev).slice(8, 10)))).padStart(2, "0")}`;

  const [now, before, accounts, openInvoices, projects, tasks] = await Promise.all([
    monthTotals(ym, scope),
    monthTotals(prev, scope, sameDayPrev),
    accountBalances(),
    scope === "casa"
      ? Promise.resolve([])
      : d
          .select({ i: schema.invoices, client: schema.clients.name })
          .from(schema.invoices)
          .innerJoin(schema.clients, eq(schema.invoices.clientId, schema.clients.id))
          .where(and(eq(schema.invoices.kind, "invoice"), eq(schema.invoices.status, "issued")))
          .orderBy(asc(schema.invoices.dueDate)),
    d.select().from(schema.projects).where(eq(schema.projects.status, "active")).orderBy(asc(schema.projects.name)),
    d
      .select({ t: schema.tasks })
      .from(schema.tasks)
      .innerJoin(schema.projects, eq(schema.tasks.projectId, schema.projects.id))
      .where(and(ne(schema.tasks.status, "done"), eq(schema.projects.status, "active")))
      .orderBy(asc(sql`coalesce(${schema.tasks.dueDate}, '9999-12-31')`), asc(schema.tasks.position)),
  ]);

  // Cuentas del ámbito (las compartidas cuentan en ambos).
  const scoped = accounts.filter((a) => a.tracksMoney && (scope === "todo" || a.scope === "shared" || a.scope === (scope === "negocio" ? "business" : "personal")));
  const money = scoped.filter((a) => a.kind !== "credit");
  const credit = scoped.filter((a) => a.kind === "credit");
  const sum = (list: typeof scoped, cur: "DOP" | "USD") => round2(list.filter((a) => a.currency === cur).reduce((n, a) => n + a.balance, 0));

  const receivable = openInvoices.map(({ i, client }) => {
    const rate = i.currency === "USD" ? i.exchangeRate : 1;
    const due = round2((i.total - i.itbisWithheld - i.isrWithheld - i.amountPaid) * rate);
    const late = !!i.dueDate && i.dueDate < today;
    const days = i.dueDate ? Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${i.dueDate}T12:00:00Z`)) / 86_400_000) : 0;
    return { id: i.id, number: i.encf ?? String(i.number), client: /\(([^)]{2,30})\)\s*$/.exec(client)?.[1] ?? client, due, late, days, dueDate: i.dueDate };
  }).filter((r) => r.due > 0.009);

  const byProject = projects.map((p) => {
    const mine = tasks.filter((x) => x.t.projectId === p.id).map((x) => x.t);
    const overdue = mine.filter((t) => t.dueDate && t.dueDate < today);
    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      key: p.key,
      color: p.color,
      open: mine.length,
      overdue: overdue.length,
      doing: mine.filter((t) => t.status === "doing" || t.status === "review").length,
      next: mine.slice(0, 3).map((t) => ({ id: t.id, number: t.number, title: t.title, dueDate: t.dueDate, status: t.status, priority: t.priority, late: !!t.dueDate && t.dueDate < today })),
    };
  }).sort((a, b) => b.overdue - a.overdue || b.open - a.open);

  const pct = (a: number, b: number) => (b > 0 ? Math.round(((a - b) / b) * 100) : null);
  return {
    month: { income: now.income, expense: now.expense, net: round2(now.income - now.expense), incomeDelta: pct(now.income, before.income), expenseDelta: pct(now.expense, before.expense), prevIncome: before.income, prevExpense: before.expense, topCats: now.topCats },
    cash: {
      available: sum(money, "DOP"),
      availableUsd: sum(money, "USD"),
      debt: sum(credit, "DOP"),
      debtUsd: sum(credit, "USD"),
      accounts: money.map((a) => ({ id: a.id, name: a.name, balance: a.balance, currency: a.currency, color: a.color })).sort((a, b) => b.balance - a.balance).slice(0, 4),
    },
    receivable: {
      total: round2(receivable.reduce((n, r) => n + r.due, 0)),
      overdue: round2(receivable.filter((r) => r.late).reduce((n, r) => n + r.due, 0)),
      rows: receivable.slice(0, 5),
      count: receivable.length,
    },
    projects: byProject,
    openTasks: tasks.length,
    overdueTasks: byProject.reduce((n, p) => n + p.overdue, 0),
    projectOptions: projects.map((p) => ({ id: p.id, name: p.name })),
  };
}

export type HomeData = Awaited<ReturnType<typeof homeData>>;
export const scopeOf = (v?: string): HomeScope => (v === "negocio" || v === "casa" ? v : "todo");
