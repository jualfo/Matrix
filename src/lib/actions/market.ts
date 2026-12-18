"use server";
import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { MARKET_KINDS } from "@/db/schema";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { newId } from "@/lib/crypto";
import { MarketError, saveTwelveKey } from "@/lib/market/data";
import { toActionError, type ActionState } from "./result";

export type MarketState = (ActionState & { info?: string }) | undefined;
const fail = (e: unknown): MarketState => (e instanceof MarketError ? { error: e.message } : toActionError(e));
const sym = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .transform((v) => v.toUpperCase());

export async function connectTwelve(_p: MarketState, form: FormData): Promise<MarketState> {
  try {
    const { user } = await authorize();
    const key = z.string().trim().min(10, "Pega la API key").parse(form.get("key"));
    await saveTwelveKey(key);
    await recordActivity({ actorId: user.id, verb: "market.connected", entityType: "settings", summary: "Conectó Twelve Data (datos de mercado)" });
    revalidatePath("/mercado", "layout");
    return { ok: true, info: "Conectado. Ya puedes ver acciones, ETF y divisas." };
  } catch (e) {
    return fail(e);
  }
}

export async function addWatch(form: FormData) {
  const { user } = await authorize();
  const input = z.object({ symbol: sym, kind: z.enum(MARKET_KINDS), name: z.string().max(120).optional() }).parse(Object.fromEntries(form));
  const [{ max }] = await db().select({ max: sql<number>`COALESCE(MAX(${schema.marketWatchlist.position}), 0)` }).from(schema.marketWatchlist).where(eq(schema.marketWatchlist.userId, user.id));
  await db()
    .insert(schema.marketWatchlist)
    .values({ id: newId(), userId: user.id, symbol: input.symbol, kind: input.kind, name: input.name || null, position: Number(max) + 1 })
    .onDuplicateKeyUpdate({ set: { name: input.name || null } });
  revalidatePath("/mercado", "layout");
}

export async function removeWatch(form: FormData) {
  const { user } = await authorize();
  await db()
    .delete(schema.marketWatchlist)
    .where(and(eq(schema.marketWatchlist.id, z.string().parse(form.get("id"))), eq(schema.marketWatchlist.userId, user.id)));
  revalidatePath("/mercado", "layout");
}

const holdingInput = z.object({
  symbol: sym,
  kind: z.enum(MARKET_KINDS),
  name: z.string().max(120).optional().transform((v) => v || null),
  quantity: z.coerce.number().positive("La cantidad debe ser mayor que 0"),
  avgCost: z.coerce.number().min(0, "Costo no válido"),
  currency: z.enum(["USD", "DOP"]).default("USD"),
  account: z.string().max(80).optional().transform((v) => v || null),
  notes: z.string().max(500).optional().transform((v) => v || null),
});

export async function saveHolding(_p: MarketState, form: FormData): Promise<MarketState> {
  try {
    const { user } = await authorize();
    const input = holdingInput.parse(Object.fromEntries(form));
    const id = String(form.get("id") ?? "");
    if (id) await db().update(schema.marketHoldings).set(input).where(and(eq(schema.marketHoldings.id, id), eq(schema.marketHoldings.userId, user.id)));
    else await db().insert(schema.marketHoldings).values({ id: newId(), userId: user.id, ...input });
    revalidatePath("/mercado", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteHolding(form: FormData) {
  const { user } = await authorize();
  await db()
    .delete(schema.marketHoldings)
    .where(and(eq(schema.marketHoldings.id, z.string().parse(form.get("id"))), eq(schema.marketHoldings.userId, user.id)));
  revalidatePath("/mercado", "layout");
}

export async function saveMarketAlert(_p: MarketState, form: FormData): Promise<MarketState> {
  try {
    const { user } = await authorize();
    const input = z
      .object({ symbol: sym, kind: z.enum(MARKET_KINDS), op: z.enum(["above", "below"]), price: z.coerce.number().positive("Pon un precio"), note: z.string().max(200).optional().transform((v) => v || null) })
      .parse(Object.fromEntries(form));
    await db().insert(schema.marketAlerts).values({ id: newId(), userId: user.id, ...input });
    revalidatePath("/mercado", "layout");
    return { ok: true, info: `Te aviso cuando ${input.symbol} ${input.op === "above" ? "suba de" : "baje de"} ${input.price}.` };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteMarketAlert(form: FormData) {
  const { user } = await authorize();
  await db()
    .delete(schema.marketAlerts)
    .where(and(eq(schema.marketAlerts.id, z.string().parse(form.get("id"))), eq(schema.marketAlerts.userId, user.id)));
  revalidatePath("/mercado", "layout");
}
