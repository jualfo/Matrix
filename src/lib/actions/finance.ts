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

export async function archiveAccount(form: FormData) {
  await authorize("billing.manage");
  const id = z.string().parse(form.get("id"));
  await db().update(schema.financeAccounts).set({ archived: true }).where(eq(schema.financeAccounts.id, id));
  revalidatePath("/finanzas", "layout");
}
