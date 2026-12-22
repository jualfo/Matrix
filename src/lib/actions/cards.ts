"use server";
import { revalidatePath } from "next/cache";
import { and, eq, gte, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { keyFromBase64, verifyTotp } from "@/lib/totp";
import { open, seal } from "@/lib/vault";
import { CARD_REVEAL_MS, digits, expiryProblem, luhn, networkOf, type CardData } from "@/lib/finance/card";

type Fail = { ok: false; error: string };
const MAX_FAILS = 5;

/**
 * Doble paso en cada uso: aunque la sesión ya tenga 2FA, ver o cambiar los datos de una tarjeta
 * pide un código nuevo. Tras 5 fallos en 15 minutos se bloquea un rato.
 */
async function secondStep(code: string, what: string) {
  const { user } = await authorize("billing.manage");
  const since = new Date(Date.now() - 15 * 60 * 1000);
  const [{ fails }] = await db()
    .select({ fails: sql<number>`count(*)` })
    .from(schema.activityLog)
    .where(and(eq(schema.activityLog.actorId, user.id), eq(schema.activityLog.verb, "card.code_failed"), gte(schema.activityLog.createdAt, since)));
  if (Number(fails) >= MAX_FAILS) throw new Error("Demasiados códigos incorrectos. Espera 15 minutos.");
  if (!user.totpKey || !/^\d{6}$/.test(code) || !verifyTotp(keyFromBase64(open(user.totpKey)), code)) {
    await recordActivity({ actorId: user.id, verb: "card.code_failed", entityType: "security", summary: `Código 2FA incorrecto al intentar ${what}` });
    throw new Error("Código incorrecto.");
  }
  return user;
}

async function account(id: string) {
  const [a] = await db().select().from(schema.financeAccounts).where(eq(schema.financeAccounts.id, z.string().max(26).parse(id))).limit(1);
  if (!a) throw new Error("No encuentro esa tarjeta.");
  return a;
}

/** Muestra los datos completos durante 15 minutos (el navegador los borra al vencer). */
export async function revealCard(id: string, code: string): Promise<{ ok: true; data: CardData; expiresAt: number } | Fail> {
  try {
    const a = await account(id);
    if (!a.cardSecret) return { ok: false, error: "Esta tarjeta no tiene datos completos guardados." };
    const user = await secondStep(code, `ver la tarjeta ${a.name}`);
    await db().update(schema.financeAccounts).set({ cardRevealedAt: new Date() }).where(eq(schema.financeAccounts.id, a.id));
    await recordActivity({ actorId: user.id, verb: "card.revealed", entityType: "finance", entityId: a.id, summary: `Vio los datos de la tarjeta ${a.name}${a.last4 ? ` ··${a.last4}` : ""}` });
    return { ok: true, data: JSON.parse(open(a.cardSecret)) as CardData, expiresAt: Date.now() + CARD_REVEAL_MS };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No se pudo abrir." };
  }
}

const cardInput = z.object({
  code: z.string().trim(),
  number: z
    .string()
    .transform(digits)
    .refine(luhn, "El número de tarjeta no es válido (revisa los dígitos)"),
  nameOnCard: z.string().trim().max(80).optional().transform((v) => v || null),
  expiry: z.string().trim().max(7).optional().transform((v) => v || null),
  cvv: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || null)
    .refine((v) => v === null || /^\d{3,4}$/.test(v), "El CVV son 3 o 4 dígitos"),
  bankPhone: z.string().trim().max(40).optional().transform((v) => v || null),
  notes: z.string().trim().max(500).optional().transform((v) => v || null),
});

/** Guarda (o reemplaza) los datos completos de una tarjeta, cifrados. También pide el código. */
export async function saveCardData(id: string, form: FormData): Promise<{ ok: true } | Fail> {
  try {
    const a = await account(id);
    const i = cardInput.parse(Object.fromEntries(form));
    if (i.expiry) {
      const p = expiryProblem(i.expiry, new Date().toISOString().slice(0, 7));
      if (p && p !== "Esa tarjeta ya está vencida") throw new Error(p);
    }
    const user = await secondStep(i.code, `guardar la tarjeta ${a.name}`);
    const data: CardData = { number: i.number, nameOnCard: i.nameOnCard, expiry: i.expiry, cvv: i.cvv, bankPhone: i.bankPhone, notes: i.notes };
    const last4 = i.number.slice(-4);
    await db().update(schema.financeAccounts).set({ cardSecret: seal(JSON.stringify(data)), last4, network: networkOf(i.number) }).where(eq(schema.financeAccounts.id, a.id));
    await recordActivity({ actorId: user.id, verb: "card.saved", entityType: "finance", entityId: a.id, summary: `Guardó los datos completos de la tarjeta ${a.name} ··${last4}` });
    revalidatePath("/finanzas", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof z.ZodError ? (e.issues[0]?.message ?? "Datos no válidos") : e instanceof Error ? e.message : "No se pudo guardar." };
  }
}

/** Borra los datos completos y deja solo la tarjeta con sus 4 últimos dígitos. */
export async function forgetCardData(id: string, code: string): Promise<{ ok: true } | Fail> {
  try {
    const a = await account(id);
    const user = await secondStep(code, `borrar los datos de ${a.name}`);
    await db().update(schema.financeAccounts).set({ cardSecret: null }).where(eq(schema.financeAccounts.id, a.id));
    await recordActivity({ actorId: user.id, verb: "card.forgotten", entityType: "finance", entityId: a.id, summary: `Borró los datos completos de la tarjeta ${a.name}` });
    revalidatePath("/finanzas", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No se pudo borrar." };
  }
}
