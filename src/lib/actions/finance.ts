"use server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { newId } from "@/lib/crypto";
import { formatMoney } from "@/lib/billing/money";
import { toActionError, type ActionState } from "./result";

const opt = (n: number) => z.string().trim().max(n).optional().transform((v) => v || null);

const entryInput = z.object({
  kind: z.enum(["income", "expense"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description: z.string().trim().min(1, "Describe el movimiento").max(300),
  category: z.string().trim().min(1).max(60),
  amount: z.coerce.number().positive("El monto debe ser mayor que 0"),
  currency: z.enum(["DOP", "USD"]),
  exchangeRate: z.coerce.number().positive().default(1),
  supplierName: opt(150),
  supplierRnc: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.replace(/\D/g, "") : null))
    .refine((v) => !v || v.length === 9 || v.length === 11, "RNC (9) o cédula (11 dígitos)"),
  ncf: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.toUpperCase() : null))
    .refine((v) => !v || /^(B\d{10}|E\d{12})$/.test(v), "NCF no válido (B0100000001 o E310000000001)"),
  itbis: z.coerce.number().min(0).default(0),
  expenseType: opt(2),
  paymentMethod: opt(2),
  projectId: opt(26),
  scope: z.enum(["business", "personal"]).default("business"),
  accountId: opt(26),
  person: opt(60),
  receiptFileId: opt(26),
  notes: opt(2000),
});

export async function saveEntry(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize("billing.manage");
    const input = entryInput.parse(Object.fromEntries(form));
    const id = String(form.get("id") ?? "");
    // Lo personal no entra en el 606 ni en el ITBIS adelantado: se guarda sin datos fiscales.
    const values = {
      ...input,
      exchangeRate: input.currency === "USD" ? input.exchangeRate : 1,
      ...(input.scope === "personal" ? { expenseType: null, ncf: input.ncf, projectId: null } : {}),
    };
    if (id) await db().update(schema.financeEntries).set(values).where(eq(schema.financeEntries.id, id));
    else {
      await db().insert(schema.financeEntries).values({ id: newId(), ...values, createdBy: user.id });
      await recordActivity({
        actorId: user.id,
        verb: input.kind === "income" ? "finance.income" : "finance.expense",
        entityType: "finance",
        projectId: input.projectId,
        summary: `${input.kind === "income" ? "Registró un ingreso" : "Registró un gasto"}: ${input.description} (${formatMoney(input.amount, input.currency)})`,
      });
    }
    revalidatePath("/finanzas", "layout");
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

export async function deleteEntry(form: FormData) {
  await authorize("billing.manage");
  await db().delete(schema.financeEntries).where(eq(schema.financeEntries.id, z.string().parse(form.get("id"))));
  revalidatePath("/finanzas", "layout");
}

const goalInput = z.object({
  name: z.string().trim().min(1).max(160),
  metric: z.enum(["income_month", "income_year", "billing_month", "custom"]),
  target: z.coerce.number().positive(),
  current: z.coerce.number().min(0).default(0),
  dueDate: z
    .string()
    .optional()
    .transform((v) => v || null),
});

export async function saveGoal(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    await authorize("billing.manage");
    const input = goalInput.parse(Object.fromEntries(form));
    const id = String(form.get("id") ?? "");
    if (id) await db().update(schema.goals).set(input).where(eq(schema.goals.id, id));
    else await db().insert(schema.goals).values({ id: newId(), ...input });
    revalidatePath("/finanzas", "layout");
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

export async function deleteGoal(form: FormData) {
  await authorize("billing.manage");
  await db().delete(schema.goals).where(eq(schema.goals.id, z.string().parse(form.get("id"))));
  revalidatePath("/finanzas", "layout");
}

/** Anota el avance de una meta manual (las de ingresos se actualizan solas). */
export async function checkInGoal(input: { id: string; value: number; note?: string }) {
  const { user } = await authorize("billing.manage");
  const { id, value, note } = z.object({ id: z.string().min(1), value: z.number().finite().min(0).max(1e12), note: z.string().max(240).optional() }).parse(input);
  const [goal] = await db().select().from(schema.goals).where(eq(schema.goals.id, id)).limit(1);
  if (!goal) throw new Error("Esa meta ya no existe.");
  if (goal.metric !== "custom") throw new Error("Esta meta se actualiza sola con tus cobros.");
  await db().update(schema.goals).set({ current: value }).where(eq(schema.goals.id, id));
  await recordActivity({ actorId: user.id, verb: "finance.goal", entityType: "finance", summary: `Anotó avance en la meta ${goal.name}: ${formatMoney(value, "DOP")}${note ? ` (${note})` : ""}` });
  revalidatePath("/finanzas", "layout");
}

// ─── Cuentas y tarjetas ──────────────────────────────────────────
const accountInput = z.object({
  name: z.string().trim().min(1, "Ponle un nombre").max(80),
  kind: z.enum(["bank", "credit", "debit", "cash", "wallet"]),
  institution: opt(80),
  last4: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.replace(/\D/g, "").slice(-4) : null))
    .refine((v) => !v || v.length === 4, "Solo los últimos 4 dígitos"),
  scope: z.enum(["business", "personal", "shared"]),
  owner: opt(60),
  currency: z.enum(["DOP", "USD"]),
  openingBalance: z.coerce.number().default(0),
  creditLimit: z.coerce.number().min(0).optional().transform((v) => v || null),
  closingDay: z.coerce.number().int().min(1).max(31).optional().transform((v) => v || null),
  dueDay: z.coerce.number().int().min(1).max(31).optional().transform((v) => v || null),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#1e293b"),
  /** Casilla marcada = se usa en gastos/ingresos; sin marcar = tarjeta solo guardada. */
  tracksMoney: z.literal("1").optional().transform((v) => v === "1"),
});

export async function saveAccount(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize("billing.manage");
    const input = accountInput.parse(Object.fromEntries(form));
    const id = String(form.get("id") ?? "");
    if (id) await db().update(schema.financeAccounts).set(input).where(eq(schema.financeAccounts.id, id));
    else await db().insert(schema.financeAccounts).values({ id: newId(), ...input });
    await recordActivity({ actorId: user.id, verb: "finance.account", entityType: "finance", summary: `${id ? "Editó" : "Añadió"} la cuenta ${input.name}${input.last4 ? ` ··${input.last4}` : ""}` });
    revalidatePath("/finanzas", "layout");
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

const transferInput = z.object({
  fromAccountId: z.string().min(1, "Elige la cuenta de origen").max(26),
  toAccountId: z.string().min(1, "Elige la cuenta destino").max(26),
  amount: z.coerce.number().positive("El monto debe ser mayor que 0"),
  amountTo: z.coerce.number().positive().optional().or(z.literal("").transform(() => undefined)),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: opt(200),
});

/** Mueve dinero entre dos cuentas propias (pagar la tarjeta, pasar a ahorros…): no es gasto ni ingreso. */
export async function saveTransfer(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const { user } = await authorize("billing.manage");
    const i = transferInput.parse(Object.fromEntries(form));
    if (i.fromAccountId === i.toAccountId) throw new Error("Elige dos cuentas distintas.");
    const accs = await db().select().from(schema.financeAccounts);
    const from = accs.find((a) => a.id === i.fromAccountId);
    const to = accs.find((a) => a.id === i.toAccountId);
    if (!from || !to) throw new Error("No encuentro una de las cuentas.");
    const amountTo = from.currency === to.currency ? null : (i.amountTo ?? null);
    if (from.currency !== to.currency && !amountTo) throw new Error(`Las monedas son distintas: indica cuánto llegó en ${to.currency}.`);
    await db().insert(schema.financeTransfers).values({ id: newId(), fromAccountId: from.id, toAccountId: to.id, amount: i.amount, amountTo, date: i.date, note: i.note, createdBy: user.id });
    await recordActivity({ actorId: user.id, verb: "finance.transfer", entityType: "finance", summary: `Movió ${formatMoney(i.amount, from.currency)} de ${from.name} a ${to.name}` });
    revalidatePath("/finanzas", "layout");
    return { ok: true };
  } catch (err) {
    return toActionError(err);
  }
}

export async function deleteTransfer(id: string) {
  const { user } = await authorize("billing.manage");
  await db().delete(schema.financeTransfers).where(eq(schema.financeTransfers.id, z.string().max(26).parse(id)));
  await recordActivity({ actorId: user.id, verb: "finance.transfer_deleted", entityType: "finance", summary: "Borró un movimiento entre cuentas" });
  revalidatePath("/finanzas", "layout");
}

export async function archiveAccount(form: FormData) {
  await authorize("billing.manage");
  const id = z.string().parse(form.get("id"));
  await db().update(schema.financeAccounts).set({ archived: true }).where(eq(schema.financeAccounts.id, id));
  revalidatePath("/finanzas", "layout");
}
