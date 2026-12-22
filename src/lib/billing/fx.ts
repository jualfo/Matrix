import "server-only";
import { desc, lte, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, todayLocal } from "@/lib/dates";
import { parseBcrdXlsx, type DayRate } from "./fx-parse";

/** Tasa de referencia del dólar (mercado spot) que publica el Banco Central cada día hábil. */
export const BCRD_URL = "https://cdn.bancentral.gov.do/documents/estadisticas/mercado-cambiario/documents/TASA_DOLAR_REFERENCIA_MC.xlsx";

/** Descarga el archivo del Banco Central y guarda los últimos `keep` días publicados. */
export async function syncBcrdRates(keep = 90): Promise<{ saved: number; latest: DayRate | null }> {
  const res = await fetch(BCRD_URL, { signal: AbortSignal.timeout(30_000), headers: { "user-agent": "Matrix/1.0 (+https://matrix.juliojimenezdev.com)" } });
  if (!res.ok) throw new Error(`Banco Central respondió ${res.status}`);
  const rows = parseBcrdXlsx(Buffer.from(await res.arrayBuffer()));
  if (!rows.length) throw new Error("El archivo del Banco Central no trajo tasas.");
  const recent = rows.slice(-keep);
  await db()
    .insert(schema.exchangeRates)
    .values(recent.map((r) => ({ ...r, fetchedAt: new Date() })))
    .onDuplicateKeyUpdate({ set: { buy: sql`VALUES(buy)`, sell: sql`VALUES(sell)`, fetchedAt: sql`VALUES(fetched_at)` } });
  return { saved: recent.length, latest: recent.at(-1) ?? null };
}

/** La última tasa publicada hasta ese día (los fines de semana y feriados usan la del día hábil anterior). */
export async function bcrdRate(day: string): Promise<DayRate | null> {
  const [r] = await db().select().from(schema.exchangeRates).where(lte(schema.exchangeRates.day, day)).orderBy(desc(schema.exchangeRates.day)).limit(1);
  return r ? { day: r.day, buy: r.buy, sell: r.sell } : null;
}

/** Tasa para facturar: la venta del Banco Central del día (o del último día hábil). Si falta, intenta bajarla. */
export async function invoiceRate(day: string): Promise<DayRate | null> {
  let r = await bcrdRate(day);
  // Sin tasa, o la guardada tiene más de 4 días frente a una fecha que ya pasó: se intenta actualizar.
  const stale = !r || (r.day < addDays(day, -4) && day <= todayLocal());
  if (stale) {
    try {
      await syncBcrdRates();
      r = await bcrdRate(day);
    } catch (e) {
      console.error("[fx] Banco Central", e);
    }
  }
  return r;
}

/** Cron: una vez por hora entre las 9 a. m. y las 7 p. m. de días laborables (hora RD), si aún no está la de hoy. */
export async function fxTick(now = new Date()) {
  const local = new Date(now.getTime() - 4 * 3_600_000);
  const hour = local.getUTCHours();
  const wd = local.getUTCDay();
  if (wd === 0 || wd === 6 || hour < 9 || hour > 19) return { skipped: true };
  const today = todayLocal(now);
  const have = await bcrdRate(today);
  if (have?.day === today) return { ok: true, day: today };
  return syncBcrdRates();
}
