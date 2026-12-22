import "server-only";
import { and, asc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { round2 } from "@/lib/billing/money";

export const EXPENSE_CATEGORIES = ["Hosting y dominios", "Software y suscripciones", "Equipos", "Internet y teléfono", "Transporte", "Comida", "Casa", "Publicidad", "Servicios profesionales", "Impuestos", "Otros"];
export const INCOME_CATEGORIES = ["Servicios", "Ventas", "Intereses", "Otros"];
/** Categorías de la casa (gastos e ingresos personales, fuera de los impuestos del negocio). */
export const HOME_EXPENSE_CATEGORIES = ["Supermercado", "Alquiler o hipoteca", "Luz", "Agua", "Gas", "Internet y teléfono", "Combustible", "Transporte", "Restaurantes", "Salud y farmacia", "Educación", "Ropa", "Hogar y mantenimiento", "Entretenimiento", "Suscripciones", "Préstamos y tarjetas", "Familia", "Ahorro e inversión", "Otros"];
export const HOME_INCOME_CATEGORIES = ["Salario", "Negocio propio", "Freelance", "Remesas", "Alquileres", "Intereses", "Regalos", "Otros"];
export type Scope = "business" | "personal";
/** Tipos de bienes y servicios del 606. */
export const EXPENSE_TYPES: Record<string, string> = {
  "01": "Gastos de personal",
  "02": "Gastos por trabajos, suministros y servicios",
  "03": "Arrendamientos",
  "04": "Gastos de activos fijos",
  "05": "Gastos de representación",
  "06": "Otras deducciones admitidas",
  "07": "Gastos financieros",
  "08": "Gastos extraordinarios",
  "09": "Compras y gastos que forman parte del costo de venta",
  "10": "Adquisiciones de activos",
  "11": "Gastos de seguros",
};
export const PAYMENT_METHODS: Record<string, string> = {
  "01": "Efectivo",
  "02": "Cheque / transferencia / depósito",
  "03": "Tarjeta crédito/débito",
  "04": "Compra a crédito",
  "05": "Permuta",
  "06": "Nota de crédito",
  "07": "Mixto",
};

export type MonthPoint = { month: string; income: number; expense: number };

/** "YYYY-MM" de los últimos n meses (incluido el actual). */
export function lastMonths(today: string, n: number) {
  const [y, m] = today.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}

export const monthEnd = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};

/** Cobros de facturas (en DOP, netos de retenciones proporcionales) entre dos fechas. */
export async function paymentsBetween(from: string, to: string) {
  const rows = await db()
    .select({ p: schema.payments, rate: schema.invoices.exchangeRate, currency: schema.invoices.currency, client: schema.clients.name, number: schema.invoices.number, encf: schema.invoices.encf, projectId: schema.invoices.projectId })
    .from(schema.payments)
    .innerJoin(schema.invoices, eq(schema.payments.invoiceId, schema.invoices.id))
    .innerJoin(schema.clients, eq(schema.invoices.clientId, schema.clients.id))
    .where(and(gte(schema.payments.paidOn, from), lte(schema.payments.paidOn, to)))
    .orderBy(asc(schema.payments.paidOn));
  return rows.map((r) => ({ ...r, dop: round2(r.p.amount * (r.currency === "USD" ? r.rate : 1)) }));
}

export async function entriesBetween(from: string, to: string, kind?: "income" | "expense", scope?: Scope) {
  const conds = [gte(schema.financeEntries.date, from), lte(schema.financeEntries.date, to)];
  if (kind) conds.push(eq(schema.financeEntries.kind, kind));
  if (scope) conds.push(eq(schema.financeEntries.scope, scope));
  const rows = await db().select().from(schema.financeEntries).where(and(...conds)).orderBy(asc(schema.financeEntries.date));
  return rows.map((r) => ({ ...r, dop: round2(r.amount * (r.currency === "USD" ? r.exchangeRate : 1)) }));
}

export async function monthlySeries(today: string, n = 12): Promise<MonthPoint[]> {
  const months = lastMonths(today, n);
  const from = `${months[0]}-01`;
  const to = monthEnd(months[months.length - 1]);
  const [pays, entries] = await Promise.all([paymentsBetween(from, to), entriesBetween(from, to)]);
  const map = new Map(months.map((m) => [m, { month: m, income: 0, expense: 0 }]));
  for (const p of pays) map.get(p.p.paidOn.slice(0, 7))!.income += p.dop;
  for (const e of entries) {
    const pt = map.get(e.date.slice(0, 7));
    if (pt) pt[e.kind] += e.dop;
  }
  return [...map.values()].map((p) => ({ ...p, income: round2(p.income), expense: round2(p.expense) }));
}

/** Facturas emitidas en un mes (para ITBIS facturado y el 607). */
export async function invoicesInMonth(ym: string) {
  return db()
    .select({ i: schema.invoices, client: schema.clients })
    .from(schema.invoices)
    .innerJoin(schema.clients, eq(schema.invoices.clientId, schema.clients.id))
    .where(and(eq(schema.invoices.kind, "invoice"), inArray(schema.invoices.status, ["issued", "paid"]), gte(schema.invoices.issueDate, `${ym}-01`), lte(schema.invoices.issueDate, monthEnd(ym))))
    .orderBy(asc(schema.invoices.issueDate));
}

/** Ayuda para el IT-1: estimación, revisa siempre en la Oficina Virtual. */
export async function it1Helper(ym: string) {
  const [inv, exp] = await Promise.all([invoicesInMonth(ym), entriesBetween(`${ym}-01`, monthEnd(ym), "expense", "business")]);
  const rate = (i: (typeof inv)[number]["i"]) => (i.currency === "USD" ? i.exchangeRate : 1);
  const sales = round2(inv.reduce((n, { i }) => n + (i.subtotal - i.discountTotal) * rate(i), 0));
  const itbisBilled = round2(inv.reduce((n, { i }) => n + i.itbisTotal * rate(i), 0));
  const itbisWithheld = round2(inv.reduce((n, { i }) => n + i.itbisWithheld * rate(i), 0));
  const isrWithheld = round2(inv.reduce((n, { i }) => n + i.isrWithheld * rate(i), 0));
  const itbisPaid = round2(exp.filter((e) => e.ncf).reduce((n, e) => n + e.itbis * (e.currency === "USD" ? e.exchangeRate : 1), 0));
  const due = round2(itbisBilled - itbisWithheld - itbisPaid);
  return { invoices: inv.length, sales, itbisBilled, itbisWithheld, isrWithheld, itbisPaid, due, purchases: exp.filter((e) => e.ncf).length };
}

const clean = (s: string | null | undefined) => (s ?? "").replace(/[^0-9]/g, "");
const ymd = (d: string) => d.replaceAll("-", "");
const amt = (n: number) => (n ? n.toFixed(2) : "");

/** Formato 606 (compras) en TXT delimitado por «|». */
export async function build606(ym: string, rnc: string) {
  const rows = (await entriesBetween(`${ym}-01`, monthEnd(ym), "expense", "business")).filter((e) => e.ncf && e.supplierRnc);
  const lines = rows.map((e) => {
    const id = clean(e.supplierRnc);
    const rate = e.currency === "USD" ? e.exchangeRate : 1;
    const total = round2((e.amount - e.itbis) * rate);
    const services = ["01", "02", "03", "05", "06", "07", "08", "11"].includes(e.expenseType ?? "02");
    return [
      id,
      id.length === 9 ? "1" : "2",
      e.expenseType ?? "02",
      e.ncf,
      "",
      ymd(e.date),
      ymd(e.date),
      amt(services ? total : 0),
      amt(services ? 0 : total),
      amt(total),
      amt(round2(e.itbis * rate)),
      "",
      "",
      "",
      amt(round2(e.itbis * rate)),
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      e.paymentMethod ?? "02",
    ].join("|");
  });
  return { count: rows.length, text: [`606|${clean(rnc)}|${ym.replace("-", "")}|${rows.length}`, ...lines].join("\r\n") };
}

/** Formato 607 (ventas) en TXT delimitado por «|». */
export async function build607(ym: string, rnc: string) {
  const inv = await invoicesInMonth(ym);
  const paid = inv.length
    ? await db()
        .select({ invoiceId: schema.payments.invoiceId, last: sql<string>`MAX(${schema.payments.paidOn})` })
        .from(schema.payments)
        .where(inArray(schema.payments.invoiceId, inv.map(({ i }) => i.id)))
        .groupBy(schema.payments.invoiceId)
    : [];
  const lines = inv.map(({ i, client }) => {
    const id = clean(client.rnc);
    const rate = i.currency === "USD" ? i.exchangeRate : 1;
    const base = round2((i.subtotal - i.discountTotal) * rate);
    const withheldOn = i.itbisWithheld || i.isrWithheld ? paid.find((p) => p.invoiceId === i.id)?.last : null;
    const net = round2((i.total - i.itbisWithheld - i.isrWithheld) * rate);
    return [
      id,
      id ? (id.length === 9 ? "1" : "2") : "3",
      i.encf ?? "",
      "",
      "01",
      ymd(i.issueDate),
      withheldOn ? ymd(withheldOn) : "",
      amt(base),
      amt(round2(i.itbisTotal * rate)),
      amt(round2(i.itbisWithheld * rate)),
      "",
      amt(round2(i.isrWithheld * rate)),
      "",
      "",
      "",
      "",
      "",
      i.status === "paid" ? amt(net) : "",
      "",
      i.status === "paid" ? "" : amt(net),
      "",
      "",
      "",
    ].join("|");
  });
  return { count: inv.length, text: [`607|${clean(rnc)}|${ym.replace("-", "")}|${inv.length}`, ...lines].join("\r\n") };
}

/** Valor actual de una meta automática. */
export async function goalCurrent(metric: string, today: string, manual: number) {
  const ym = today.slice(0, 7);
  if (metric === "income_month") {
    const [p, e] = await Promise.all([paymentsBetween(`${ym}-01`, monthEnd(ym)), entriesBetween(`${ym}-01`, monthEnd(ym), "income")]);
    return round2(p.reduce((n, x) => n + x.dop, 0) + e.reduce((n, x) => n + x.dop, 0));
  }
  if (metric === "income_year") {
    const y = today.slice(0, 4);
    const [p, e] = await Promise.all([paymentsBetween(`${y}-01-01`, `${y}-12-31`), entriesBetween(`${y}-01-01`, `${y}-12-31`, "income")]);
    return round2(p.reduce((n, x) => n + x.dop, 0) + e.reduce((n, x) => n + x.dop, 0));
  }
  if (metric === "billing_month") {
    const inv = await invoicesInMonth(ym);
    return round2(inv.reduce((n, { i }) => n + i.total * (i.currency === "USD" ? i.exchangeRate : 1), 0));
  }
  return manual;
}

/** Opciones del formulario de movimientos (categorías, cuentas, personas, proyectos). */
export async function entryFormOptions() {
  const d = db();
  const [projects, accounts, people] = await Promise.all([
    d.select({ id: schema.projects.id, name: schema.projects.name }).from(schema.projects).where(sql`${schema.projects.status} <> 'archived'`).orderBy(asc(schema.projects.name)),
    d.select({ id: schema.financeAccounts.id, name: schema.financeAccounts.name, last4: schema.financeAccounts.last4, scope: schema.financeAccounts.scope }).from(schema.financeAccounts).where(and(eq(schema.financeAccounts.archived, false), eq(schema.financeAccounts.tracksMoney, true))).orderBy(asc(schema.financeAccounts.name)),
    d.selectDistinct({ person: schema.financeEntries.person }).from(schema.financeEntries).where(sql`${schema.financeEntries.person} is not null`),
  ]);
  return {
    incomeCats: INCOME_CATEGORIES,
    expenseCats: EXPENSE_CATEGORIES,
    homeIncomeCats: HOME_INCOME_CATEGORIES,
    homeExpenseCats: HOME_EXPENSE_CATEGORIES,
    types: EXPENSE_TYPES,
    methods: PAYMENT_METHODS,
    projects,
    accounts,
    people: [...new Set(["Yo", ...people.map((p) => p.person!).filter(Boolean)])],
  };
}

/** Saldo de cada cuenta: saldo de partida + ingresos − gastos ligados a ella (en su moneda). */
export async function accountBalances() {
  const d = db();
  const [accounts, sums, transfers] = await Promise.all([
    d.select().from(schema.financeAccounts).where(eq(schema.financeAccounts.archived, false)).orderBy(asc(schema.financeAccounts.name)),
    d
      .select({ accountId: schema.financeEntries.accountId, kind: schema.financeEntries.kind, total: sql<number>`sum(${schema.financeEntries.amount})`, month: sql<number>`sum(case when ${schema.financeEntries.date} >= date_format(curdate(), '%Y-%m-01') then ${schema.financeEntries.amount} else 0 end)` })
      .from(schema.financeEntries)
      .where(sql`${schema.financeEntries.accountId} is not null`)
      .groupBy(schema.financeEntries.accountId, schema.financeEntries.kind),
    d.select().from(schema.financeTransfers),
  ]);
  return accounts.map((a) => {
    const mine = sums.filter((s) => s.accountId === a.id);
    // Lo que entra por transferencia suma como ingreso y lo que sale, como gasto (en una tarjeta, pagarla baja la deuda).
    const tIn = transfers.filter((t) => t.toAccountId === a.id).reduce((s, t) => s + Number(t.amountTo ?? t.amount), 0);
    const tOut = transfers.filter((t) => t.fromAccountId === a.id).reduce((s, t) => s + Number(t.amount), 0);
    const inc = Number(mine.find((m) => m.kind === "income")?.total ?? 0) + tIn;
    const exp = Number(mine.find((m) => m.kind === "expense")?.total ?? 0) + tOut;
    const spentMonth = Number(mine.find((m) => m.kind === "expense")?.month ?? 0);
    // En una tarjeta de crédito el «saldo» es lo que se debe.
    const balance = a.kind === "credit" ? round2(a.openingBalance + exp - inc) : round2(a.openingBalance + inc - exp);
    // Los datos cifrados de la tarjeta nunca salen de aquí: solo si los hay.
    const { cardSecret, ...rest } = a;
    return { ...rest, hasCardData: !!cardSecret, balance, spentMonth: round2(spentMonth) };
  });
}
