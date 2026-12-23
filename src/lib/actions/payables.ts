"use server";
import { revalidatePath } from "next/cache";
import { and, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { newId } from "@/lib/crypto";
import { todayLocal } from "@/lib/dates";
import { formatMoney } from "@/lib/billing/money";
import { generateFor } from "@/lib/finance/payables";
import { toActionError, type ActionState } from "./result";

const opt = (n: number) => z.string().trim().max(n).optional().transform((v) => v || null);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida");
const rnc = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v.replace(/\D/g, "") : null))
  .refine((v) => !v || v.length === 9 || v.length === 11, "RNC (9) o cédula (11 dígitos)");
const ncf = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v.toUpperCase() : null))
  .refine((v) => !v || /^(B\d{10}|E\d{12})$/.test(v), "NCF no válido (B0100000001 o E310000000001)");

const refresh = () => revalidatePath("/finanzas", "layout");

// ─── Facturas por pagar ─────────────────────────────────────

const billInput = z.object({
  description: z.string().trim().min(1, "Describe la factura").max(300),
  category: z.string().trim().min(1).max(60),
  amount: z.coerce.number().positive("El monto debe ser mayor que 0"),
  currency: z.enum(["DOP", "USD"]).default("DOP"),
  scope: z.enum(["business", "personal"]).default("business"),
  supplierName: opt(150),
  supplierRnc: rnc,
  ncf,
  itbis: z.coerce.number().min(0).default(0),
  expenseType: opt(2),
  projectId: opt(26),
  accountId: opt(26),
  /** Fecha de la factura (el escáner la manda como «date»). */
  issueDate: day.optional().or(z.literal("")).transform((v) => v || null),
  dueDate: day,
  receiptFileId: opt(26),
  notes: opt(2000),
});

/** Carga una factura por pagar (o la edita si viene «id»). */
export async function savePayable(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize("billing.manage");
    const raw = Object.fromEntries(form) as Record<string, string>;
    const input = billInput.parse({ ...raw, issueDate: raw.issueDate ?? raw.date });
    const values = { ...input, ...(input.scope === "personal" ? { expenseType: null, projectId: null } : {}) };
    const id = String(form.get("id") ?? "");
    if (id) {
      await db().update(schema.payables).set(values).where(and(eq(schema.payables.id, id), eq(schema.payables.status, "pending")));
    } else {
      await db().insert(schema.payables).values({ id: newId(), source: "bill", ...values, createdBy: user.id });
      await recordActivity({ actorId: user.id, verb: "finance.payable", entityType: "finance", projectId: input.projectId, summary: `Cargó una factura por pagar: ${input.description} (${formatMoney(input.amount, input.currency)}, vence ${input.dueDate})` });
    }
    refresh();
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

const payInput = z.object({
  id: z.string().min(1),
  date: day,
  amount: z.coerce.number().positive("El monto debe ser mayor que 0"),
  accountId: opt(26),
  paymentMethod: z.string().regex(/^0[1-7]$/).default("02"),
  exchangeRate: z.coerce.number().positive().default(1),
  ncf,
  itbis: z.coerce.number().min(0).optional(),
});

/** Marca como pagada: crea el gasto en «Ingresos y gastos» (sale de la cuenta elegida) y lo enlaza. */
export async function markPayablePaid(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize("billing.manage");
    const input = payInput.parse(Object.fromEntries(form));
    const d = db();
    const [p] = await d.select().from(schema.payables).where(eq(schema.payables.id, input.id)).limit(1);
    if (!p) return { error: "No se encontró" };
    if (p.status !== "pending") return { error: "Ya estaba marcada." };
    const entryId = newId();
    const theNcf = input.ncf ?? p.ncf;
    await d.insert(schema.financeEntries).values({
      id: entryId,
      kind: "expense",
      date: input.date,
      description: p.description,
      category: p.category,
      amount: input.amount,
      currency: p.currency,
      exchangeRate: p.currency === "USD" ? input.exchangeRate : 1,
      supplierName: p.supplierName,
      supplierRnc: p.supplierRnc,
      ncf: theNcf,
      itbis: p.scope === "business" ? (input.itbis ?? p.itbis) : 0,
      expenseType: p.scope === "business" ? (p.expenseType ?? "02") : null,
      paymentMethod: input.paymentMethod,
      projectId: p.projectId,
      scope: p.scope,
      accountId: input.accountId ?? p.accountId,
      receiptFileId: p.receiptFileId,
      notes: [p.notes, p.source === "recurring" ? `Cuota del ${p.dueDate} (gasto recurrente)` : `Factura por pagar con vencimiento ${p.dueDate}`].filter(Boolean).join("\n"),
      createdBy: user.id,
    });
    await d.update(schema.payables).set({ status: "paid", paidAt: input.date, paidEntryId: entryId, amount: input.amount, ncf: theNcf, accountId: input.accountId ?? p.accountId }).where(eq(schema.payables.id, p.id));
    await recordActivity({ actorId: user.id, verb: "finance.expense", entityType: "finance", projectId: p.projectId, summary: `Pagó «${p.description}» (${formatMoney(input.amount, p.currency)})` });
    refresh();
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

/** Deshace el pago: borra el gasto que se creó y la deja pendiente otra vez. También reactiva una cuota saltada. */
export async function markPayableUnpaid(id: string): Promise<ActionState> {
  try {
    const { user } = await authorize("billing.manage");
    const d = db();
    const [p] = await d.select().from(schema.payables).where(eq(schema.payables.id, z.string().min(1).parse(id))).limit(1);
    if (!p || p.status === "pending") return { error: "No se encontró" };
    if (p.paidEntryId) await d.delete(schema.financeEntries).where(eq(schema.financeEntries.id, p.paidEntryId));
    await d.update(schema.payables).set({ status: "pending", paidAt: null, paidEntryId: null }).where(eq(schema.payables.id, p.id));
    await recordActivity({ actorId: user.id, verb: "finance.payable", entityType: "finance", projectId: p.projectId, summary: `Volvió a dejar pendiente «${p.description}»${p.paidEntryId ? " y borró su gasto" : ""}` });
    refresh();
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

/** Salta una cuota (este mes no se paga) sin borrar el gasto recurrente. */
export async function skipPayable(id: string): Promise<ActionState> {
  try {
    const { user } = await authorize("billing.manage");
    const [p] = await db().select().from(schema.payables).where(eq(schema.payables.id, z.string().min(1).parse(id))).limit(1);
    if (!p || p.status !== "pending") return { error: "No se encontró" };
    await db().update(schema.payables).set({ status: "skipped", paidAt: todayLocal() }).where(eq(schema.payables.id, p.id));
    await recordActivity({ actorId: user.id, verb: "finance.payable", entityType: "finance", summary: `Saltó la cuota del ${p.dueDate} de «${p.description}»` });
    refresh();
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

/** Borra una factura por pagar pendiente (la factura escaneada sigue en Archivos). */
export async function deletePayable(id: string): Promise<ActionState> {
  try {
    const { user } = await authorize("billing.manage");
    const [p] = await db().select().from(schema.payables).where(eq(schema.payables.id, z.string().min(1).parse(id))).limit(1);
    if (!p) return { error: "No se encontró" };
    if (p.status === "paid") return { error: "Está pagada: primero deshaz el pago." };
    await db().delete(schema.payables).where(eq(schema.payables.id, p.id));
    await recordActivity({ actorId: user.id, verb: "finance.payable", entityType: "finance", summary: `Borró «${p.description}» de por pagar` });
    refresh();
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

// ─── Gastos recurrentes ─────────────────────────────────────

const recurringInput = z.object({
  description: z.string().trim().min(1, "Ponle un nombre").max(300),
  category: z.string().trim().min(1).max(60),
  amount: z.coerce.number().positive("El monto debe ser mayor que 0"),
  currency: z.enum(["DOP", "USD"]).default("DOP"),
  scope: z.enum(["business", "personal"]).default("business"),
  supplierName: opt(150),
  supplierRnc: rnc,
  expenseType: opt(2),
  projectId: opt(26),
  accountId: opt(26),
  frequency: z.enum(["weekly", "biweekly", "monthly", "quarterly", "yearly"]),
  startDate: day,
  endDate: day.optional().or(z.literal("")).transform((v) => v || null),
  leadDays: z.coerce.number().int().min(0).max(60).default(5),
  notes: opt(2000),
});

export async function saveRecurring(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize("billing.manage");
    const input = recurringInput.parse(Object.fromEntries(form));
    if (input.endDate && input.endDate < input.startDate) return { error: "La fecha final es antes de la primera." };
    const values = { ...input, ...(input.scope === "personal" ? { expenseType: null, projectId: null } : {}) };
    const d = db();
    const id = String(form.get("id") ?? "");
    let row: typeof schema.recurringExpenses.$inferSelect | undefined;
    if (id) {
      const [old] = await d.select().from(schema.recurringExpenses).where(eq(schema.recurringExpenses.id, id)).limit(1);
      if (!old) return { error: "No se encontró" };
      // Si cambian la fecha o la frecuencia, se recalcula desde la nueva fecha (lo ya generado no se duplica).
      const restart = old.startDate !== input.startDate || old.frequency !== input.frequency;
      await d.update(schema.recurringExpenses).set({ ...values, ...(restart ? { nextDue: input.startDate } : {}) }).where(eq(schema.recurringExpenses.id, id));
      // Las cuotas pendientes toman el monto y los datos nuevos.
      await d
        .update(schema.payables)
        .set({ description: values.description, category: values.category, amount: values.amount, currency: values.currency, scope: values.scope, supplierName: values.supplierName, supplierRnc: values.supplierRnc, expenseType: values.expenseType, projectId: values.projectId, accountId: values.accountId })
        .where(and(eq(schema.payables.recurringId, id), eq(schema.payables.status, "pending")));
      [row] = await d.select().from(schema.recurringExpenses).where(eq(schema.recurringExpenses.id, id)).limit(1);
    } else {
      const newRow = { id: newId(), ...values, nextDue: input.startDate, createdBy: user.id };
      await d.insert(schema.recurringExpenses).values(newRow);
      [row] = await d.select().from(schema.recurringExpenses).where(eq(schema.recurringExpenses.id, newRow.id)).limit(1);
      await recordActivity({ actorId: user.id, verb: "finance.recurring", entityType: "finance", summary: `Creó el gasto recurrente «${input.description}» (${formatMoney(input.amount, input.currency)})` });
    }
    if (row) await generateFor(row);
    refresh();
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

/** Pausa o reanuda un gasto recurrente. Al pausarlo se quitan sus cuotas pendientes que aún no vencen. */
export async function setRecurringActive(id: string, active: boolean): Promise<ActionState> {
  try {
    const { user } = await authorize("billing.manage");
    const d = db();
    const [r] = await d.select().from(schema.recurringExpenses).where(eq(schema.recurringExpenses.id, z.string().min(1).parse(id))).limit(1);
    if (!r) return { error: "No se encontró" };
    await d.update(schema.recurringExpenses).set({ active }).where(eq(schema.recurringExpenses.id, r.id));
    if (active) await generateFor({ ...r, active: true });
    else await d.delete(schema.payables).where(and(eq(schema.payables.recurringId, r.id), eq(schema.payables.status, "pending"), gt(schema.payables.dueDate, todayLocal())));
    await recordActivity({ actorId: user.id, verb: "finance.recurring", entityType: "finance", summary: `${active ? "Reanudó" : "Pausó"} el gasto recurrente «${r.description}»` });
    refresh();
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

/** Borra el gasto recurrente y sus cuotas pendientes; lo ya pagado se queda en Ingresos y gastos. */
export async function deleteRecurring(id: string): Promise<ActionState> {
  try {
    const { user } = await authorize("billing.manage");
    const d = db();
    const [r] = await d.select().from(schema.recurringExpenses).where(eq(schema.recurringExpenses.id, z.string().min(1).parse(id))).limit(1);
    if (!r) return { error: "No se encontró" };
    await d.delete(schema.payables).where(and(eq(schema.payables.recurringId, r.id), eq(schema.payables.status, "pending")));
    await d.update(schema.payables).set({ recurringId: null }).where(eq(schema.payables.recurringId, r.id));
    await d.delete(schema.recurringExpenses).where(eq(schema.recurringExpenses.id, r.id));
    await recordActivity({ actorId: user.id, verb: "finance.recurring", entityType: "finance", summary: `Borró el gasto recurrente «${r.description}»` });
    refresh();
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}
