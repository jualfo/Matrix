import "server-only";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { MarketKind } from "@/db/schema";
import { newId } from "@/lib/crypto";
import { getQuotes, type Quote } from "./data";

export const DEFAULT_WATCH: { symbol: string; kind: MarketKind; name?: string }[] = [
  { symbol: "AAPL", kind: "stock" },
  { symbol: "TSLA", kind: "stock" },
  { symbol: "NVDA", kind: "stock" },
  { symbol: "SPY", kind: "etf" },
  { symbol: "ES", kind: "future" },
  { symbol: "NQ", kind: "future" },
  { symbol: "CL", kind: "future" },
  { symbol: "GC", kind: "future" },
  { symbol: "BTC", kind: "crypto", name: "Bitcoin" },
  { symbol: "ETH", kind: "crypto", name: "Ethereum" },
  { symbol: "USD/DOP", kind: "forex", name: "Dólar / Peso dominicano" },
  { symbol: "EUR/USD", kind: "forex", name: "Euro / Dólar" },
];

/** Watchlist del usuario; la primera vez se llena con una lista inicial. */
export async function watchlist(userId: string) {
  let rows = await db().select().from(schema.marketWatchlist).where(eq(schema.marketWatchlist.userId, userId)).orderBy(asc(schema.marketWatchlist.position));
  if (!rows.length) {
    await db()
      .insert(schema.marketWatchlist)
      .values(DEFAULT_WATCH.map((w, i) => ({ id: newId(), userId, symbol: w.symbol, kind: w.kind, name: w.name ?? null, position: i })));
    rows = await db().select().from(schema.marketWatchlist).where(eq(schema.marketWatchlist.userId, userId)).orderBy(asc(schema.marketWatchlist.position));
  }
  return rows;
}

export type HoldingRow = {
  id: string;
  symbol: string;
  kind: MarketKind;
  name: string;
  quantity: number;
  avgCost: number;
  currency: string;
  account: string | null;
  price: number | null;
  value: number | null;
  cost: number;
  pnl: number | null;
  pnlPct: number | null;
  dayChange: number | null;
  quote: Quote;
};

/** Cartera con precios actuales, en USD, y su equivalente en pesos. */
export async function portfolio(userId: string) {
  const hs = await db().select().from(schema.marketHoldings).where(eq(schema.marketHoldings.userId, userId)).orderBy(asc(schema.marketHoldings.symbol));
  const [quotes, [fx]] = await Promise.all([getQuotes(hs.map((h) => ({ symbol: h.symbol, kind: h.kind, name: h.name }))), getQuotes([{ symbol: "USD/DOP", kind: "forex" }])]);
  const dop = fx.price ?? null;
  const toUsd = (amount: number, currency: string) => (currency === "DOP" && dop ? amount / dop : amount);
  const rows: HoldingRow[] = hs.map((h, i) => {
    const q = quotes[i];
    const priceUsd = q.price != null ? toUsd(q.price, q.currency) : null;
    const value = priceUsd != null ? priceUsd * h.quantity : null;
    const cost = toUsd(h.avgCost, h.currency) * h.quantity;
    const dayChange = q.change != null ? toUsd(q.change, q.currency) * h.quantity : null;
    return { id: h.id, symbol: h.symbol, kind: h.kind, name: h.name ?? q.name, quantity: h.quantity, avgCost: h.avgCost, currency: h.currency, account: h.account, price: q.price, value, cost, pnl: value != null ? value - cost : null, pnlPct: value != null && cost ? ((value - cost) / cost) * 100 : null, dayChange, quote: q };
  });
  const priced = rows.filter((r) => r.value != null);
  const value = priced.reduce((n, r) => n + (r.value ?? 0), 0);
  const cost = priced.reduce((n, r) => n + r.cost, 0);
  const day = priced.reduce((n, r) => n + (r.dayChange ?? 0), 0);
  const byKind = new Map<string, number>();
  for (const r of priced) byKind.set(r.kind, (byKind.get(r.kind) ?? 0) + (r.value ?? 0));
  return {
    rows,
    usdDop: dop,
    total: { value, cost, pnl: value - cost, pnlPct: cost ? ((value - cost) / cost) * 100 : 0, day, dayPct: value - day ? (day / (value - day)) * 100 : 0, valueDop: dop ? value * dop : null, missing: rows.length - priced.length },
    allocation: [...byKind.entries()].map(([kind, v]) => ({ kind, value: v, pct: value ? (v / value) * 100 : 0 })).sort((a, b) => b.value - a.value),
  };
}
