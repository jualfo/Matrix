import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { raiseAlert } from "@/lib/alerts";
import { getQuotes } from "./data";

/** Revisa las alertas de precio activas (desde el cron). Cada alerta salta una sola vez. */
export async function checkMarketAlerts() {
  const active = await db().select().from(schema.marketAlerts).where(eq(schema.marketAlerts.active, true));
  if (!active.length) return { checked: 0 };
  const uniq = [...new Map(active.map((a) => [`${a.kind}:${a.symbol}`, { symbol: a.symbol, kind: a.kind }])).values()];
  const quotes = await getQuotes(uniq);
  let fired = 0;
  for (const a of active) {
    const q = quotes.find((x) => x.symbol.toUpperCase() === a.symbol.toUpperCase() && x.kind === a.kind);
    if (q?.price == null) continue;
    const hit = a.op === "above" ? q.price >= a.price : q.price <= a.price;
    if (!hit) continue;
    await db().update(schema.marketAlerts).set({ active: false, triggeredAt: new Date() }).where(eq(schema.marketAlerts.id, a.id));
    await raiseAlert({
      severity: "warning",
      title: `${a.symbol} ${a.op === "above" ? "subió de" : "bajó de"} ${a.price}`,
      body: `Precio ${q.price}${q.changePct != null ? ` (${q.changePct >= 0 ? "+" : ""}${q.changePct.toFixed(2)}% hoy)` : ""}${a.note ? ` · ${a.note}` : ""}`,
      href: `/mercado?s=${encodeURIComponent(a.symbol)}&k=${a.kind}`,
      event: "market.price",
    });
    fired++;
  }
  return { checked: active.length, fired };
}
