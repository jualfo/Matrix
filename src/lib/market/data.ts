import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { MarketKind } from "@/db/schema";
import { open, seal } from "@/lib/vault";

/**
 * Datos de mercado:
 * - Acciones, ETF y divisas: Twelve Data (plan gratis: 8 créditos/min, 800/día; 1 crédito por símbolo).
 * - Cripto: CoinGecko (sin llave).
 * - USD/DOP: exchangerate-api (diario, sin llave).
 * - Futuros: el plan gratis no los trae; se siguen con su ETF equivalente y se indica.
 */
export class MarketError extends Error {}

const KEY = { scope: "workspace" as const, ownerId: "workspace", key: "market_twelvedata" };
const UA = { "User-Agent": "Matrix/1.0 (+https://matrix.juliojimenezdev.com)" };

export const FUTURE_PROXY: Record<string, { etf: string; name: string }> = {
  ES: { etf: "SPY", name: "S&P 500 (vía SPY)" },
  NQ: { etf: "QQQ", name: "Nasdaq 100 (vía QQQ)" },
  CL: { etf: "USO", name: "Petróleo WTI (vía USO)" },
  GC: { etf: "GLD", name: "Oro (vía GLD)" },
  YM: { etf: "DIA", name: "Dow Jones (vía DIA)" },
  RTY: { etf: "IWM", name: "Russell 2000 (vía IWM)" },
  SI: { etf: "SLV", name: "Plata (vía SLV)" },
  NG: { etf: "UNG", name: "Gas natural (vía UNG)" },
};

const CRYPTO_IDS: Record<string, string> = {
  BTC: "bitcoin",
  ETH: "ethereum",
  SOL: "solana",
  USDT: "tether",
  USDC: "usd-coin",
  BNB: "binancecoin",
  XRP: "ripple",
  ADA: "cardano",
  DOGE: "dogecoin",
  TRX: "tron",
  DOT: "polkadot",
  LTC: "litecoin",
  AVAX: "avalanche-2",
  LINK: "chainlink",
  MATIC: "matic-network",
};

export type Quote = {
  symbol: string;
  kind: MarketKind;
  name: string;
  price: number | null;
  change: number | null;
  changePct: number | null;
  currency: string;
  open?: number | null;
  high?: number | null;
  low?: number | null;
  prevClose?: number | null;
  volume?: number | null;
  isOpen?: boolean | null;
  at: number | null;
  via?: string;
  error?: string;
};

export type Point = { t: number; o: number; h: number; l: number; c: number; v?: number };
export type Range = "1d" | "5d" | "1m" | "6m" | "1y";

// ─── Llave ──────────────────────────────────────────────────────────
let keyCache: { at: number; value: string | null } | null = null;
export async function twelveKey(): Promise<string | null> {
  if (keyCache && Date.now() - keyCache.at < 60_000) return keyCache.value;
  const [row] = await db()
    .select()
    .from(schema.settings)
    .where(and(eq(schema.settings.scope, KEY.scope), eq(schema.settings.ownerId, KEY.ownerId), eq(schema.settings.key, KEY.key)))
    .limit(1);
  const v = row?.value as { key?: string } | undefined;
  const value = v?.key ? open(v.key) : null;
  keyCache = { at: Date.now(), value };
  return value;
}

export async function saveTwelveKey(key: string) {
  const res = await fetch(`https://api.twelvedata.com/quote?symbol=AAPL&apikey=${encodeURIComponent(key)}`, { cache: "no-store" });
  const j = (await res.json().catch(() => ({}))) as { code?: number; message?: string; symbol?: string };
  if (!j.symbol) throw new MarketError(j.message ? `Twelve Data: ${j.message}` : "La llave no funciona.");
  const value = { key: seal(key) };
  await db().insert(schema.settings).values({ ...KEY, value }).onDuplicateKeyUpdate({ set: { value } });
  keyCache = null;
}

// ─── Límite de Twelve Data: 8 créditos por minuto ───────────────────
const spent: number[] = [];
function creditsLeft() {
  const now = Date.now();
  while (spent.length && now - spent[0] > 61_000) spent.shift();
  return 8 - spent.length;
}
function spend(n: number) {
  for (let i = 0; i < n; i++) spent.push(Date.now());
}

async function twelve<T>(path: string, params: Record<string, string>, credits: number): Promise<T> {
  const key = await twelveKey();
  if (!key) throw new MarketError("Conecta Twelve Data en Mercado › Ajustes para ver acciones, ETF y divisas.");
  if (creditsLeft() < credits) throw new MarketError("Límite por minuto del plan gratis de Twelve Data; reintenta en un momento.");
  spend(credits);
  const qs = new URLSearchParams({ ...params, apikey: key });
  const res = await fetch(`https://api.twelvedata.com/${path}?${qs}`, { cache: "no-store", signal: AbortSignal.timeout(12_000) });
  const j = (await res.json()) as T & { status?: string; code?: number; message?: string };
  if ((j as { status?: string }).status === "error") throw new MarketError(`Twelve Data: ${(j as { message?: string }).message ?? "error"}`);
  return j;
}

// ─── Cotizaciones ───────────────────────────────────────────────────
const quoteCache = new Map<string, { at: number; q: Quote }>();
const qkey = (kind: string, symbol: string) => `${kind}:${symbol.toUpperCase()}`;

function nyOpen(now = new Date()) {
  const ny = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" }));
  const d = ny.getDay();
  const m = ny.getHours() * 60 + ny.getMinutes();
  return d >= 1 && d <= 5 && m >= 9 * 60 + 30 && m < 16 * 60;
}
/** Con el mercado abierto, 4 min de caché; cerrado, 30 min. Cripto, 1 min. */
const ttl = (kind: MarketKind) => (kind === "crypto" ? 60_000 : nyOpen() ? 240_000 : 1_800_000);

type TwelveQuote = { symbol: string; name: string; currency?: string; close: string; change: string; percent_change: string; open: string; high: string; low: string; previous_close: string; volume?: string; is_market_open?: boolean; timestamp: number; status?: string; message?: string };
const num = (v: unknown) => (v === undefined || v === null || v === "" ? null : Number(v));

function fromTwelve(kind: MarketKind, symbol: string, t: TwelveQuote, name?: string, via?: string): Quote {
  return {
    symbol,
    kind,
    name: name ?? t.name,
    price: num(t.close),
    change: num(t.change),
    changePct: num(t.percent_change),
    currency: t.currency ?? "USD",
    open: num(t.open),
    high: num(t.high),
    low: num(t.low),
    prevClose: num(t.previous_close),
    volume: num(t.volume),
    isOpen: t.is_market_open ?? null,
    at: t.timestamp ? t.timestamp * 1000 : null,
    via,
  };
}

export async function cryptoId(symbol: string) {
  const s = symbol.toUpperCase();
  if (CRYPTO_IDS[s]) return CRYPTO_IDS[s];
  if (/^[a-z0-9-]+$/.test(symbol) && symbol.length > 4) return symbol;
  const res = await fetch(`https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(symbol)}`, { headers: UA, cache: "no-store" });
  const j = (await res.json().catch(() => ({}))) as { coins?: { id: string; symbol: string }[] };
  const hit = j.coins?.find((c) => c.symbol.toUpperCase() === s) ?? j.coins?.[0];
  if (!hit) throw new MarketError(`No encuentro la cripto ${symbol}`);
  CRYPTO_IDS[s] = hit.id;
  return hit.id;
}

async function usdDop(): Promise<Quote> {
  const res = await fetch("https://open.er-api.com/v6/latest/USD", { cache: "no-store" });
  const j = (await res.json()) as { rates?: Record<string, number>; time_last_update_unix?: number };
  const rate = j.rates?.DOP ?? null;
  return { symbol: "USD/DOP", kind: "forex", name: "Dólar en pesos dominicanos", price: rate, change: null, changePct: null, currency: "DOP", at: (j.time_last_update_unix ?? 0) * 1000, via: "tasa de referencia diaria" };
}

export async function getQuotes(items: { symbol: string; kind: MarketKind; name?: string | null }[]): Promise<Quote[]> {
  const now = Date.now();
  const out = new Map<string, Quote>();
  const need = items.filter((i) => {
    const c = quoteCache.get(qkey(i.kind, i.symbol));
    if (c && now - c.at < ttl(i.kind)) {
      out.set(qkey(i.kind, i.symbol), c.q);
      return false;
    }
    return true;
  });

  // Cripto: una sola llamada a CoinGecko para todas.
  const cryptos = need.filter((i) => i.kind === "crypto");
  if (cryptos.length) {
    try {
      const ids = await Promise.all(cryptos.map((c) => cryptoId(c.symbol)));
      const res = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${ids.join(",")}&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true&include_last_updated_at=true`, { headers: UA, cache: "no-store" });
      const j = (await res.json()) as Record<string, { usd: number; usd_24h_change?: number; usd_24h_vol?: number; last_updated_at?: number }>;
      cryptos.forEach((c, i) => {
        const r = j[ids[i]];
        const price = r?.usd ?? null;
        const pct = r?.usd_24h_change ?? null;
        const q: Quote = { symbol: c.symbol.toUpperCase(), kind: "crypto", name: c.name ?? ids[i].replace(/(^|-)(\w)/g, (_m, s: string, ch: string) => (s ? " " : "") + ch.toUpperCase()), price, changePct: pct, change: price != null && pct != null ? price - price / (1 + pct / 100) : null, currency: "USD", volume: r?.usd_24h_vol ?? null, isOpen: true, at: (r?.last_updated_at ?? 0) * 1000, via: "24 h" };
        quoteCache.set(qkey("crypto", c.symbol), { at: now, q });
        out.set(qkey("crypto", c.symbol), q);
      });
    } catch (e) {
      cryptos.forEach((c) => out.set(qkey("crypto", c.symbol), { symbol: c.symbol, kind: "crypto", name: c.name ?? c.symbol, price: null, change: null, changePct: null, currency: "USD", at: null, error: e instanceof Error ? e.message : "Error" }));
    }
  }

  // USD/DOP: tasa diaria sin llave.
  for (const f of need.filter((i) => i.kind === "forex" && i.symbol.toUpperCase() === "USD/DOP")) {
    try {
      const q = await usdDop();
      quoteCache.set(qkey("forex", f.symbol), { at: now, q });
      out.set(qkey("forex", f.symbol), q);
    } catch {}
  }

  // El resto por Twelve Data, en lotes que quepan en el límite por minuto.
  const rest = need.filter((i) => i.kind !== "crypto" && !(i.kind === "forex" && i.symbol.toUpperCase() === "USD/DOP"));
  const sym = (i: (typeof rest)[number]) => (i.kind === "future" ? (FUTURE_PROXY[i.symbol.toUpperCase()]?.etf ?? i.symbol) : i.symbol.toUpperCase());
  const batch = rest.slice(0, Math.max(0, creditsLeft()));
  if (batch.length) {
    try {
      const j = await twelve<TwelveQuote | Record<string, TwelveQuote>>("quote", { symbol: batch.map(sym).join(",") }, batch.length);
      const bySym: Record<string, TwelveQuote> = batch.length === 1 ? { [sym(batch[0])]: j as TwelveQuote } : (j as Record<string, TwelveQuote>);
      for (const i of batch) {
        const t = bySym[sym(i)];
        const fp = i.kind === "future" ? FUTURE_PROXY[i.symbol.toUpperCase()] : null;
        const q: Quote =
          t && !t.status
            ? fromTwelve(i.kind, i.symbol.toUpperCase(), t, i.name ?? fp?.name ?? undefined, fp ? `ETF ${fp.etf}` : undefined)
            : { symbol: i.symbol, kind: i.kind, name: i.name ?? i.symbol, price: null, change: null, changePct: null, currency: "USD", at: null, error: t?.message ?? "Sin datos" };
        if (!q.error) quoteCache.set(qkey(i.kind, i.symbol), { at: now, q });
        out.set(qkey(i.kind, i.symbol), q);
      }
    } catch (e) {
      for (const i of batch) out.set(qkey(i.kind, i.symbol), { symbol: i.symbol, kind: i.kind, name: i.name ?? i.symbol, price: null, change: null, changePct: null, currency: "USD", at: null, error: e instanceof Error ? e.message : "Error" });
    }
  }
  // Lo que no cupo este minuto: último valor conocido, aunque sea viejo.
  for (const i of rest.slice(batch.length)) {
    const c = quoteCache.get(qkey(i.kind, i.symbol));
    out.set(qkey(i.kind, i.symbol), c?.q ?? { symbol: i.symbol, kind: i.kind, name: i.name ?? i.symbol, price: null, change: null, changePct: null, currency: "USD", at: null, error: "En cola (límite por minuto)" });
  }
  return items.map((i) => out.get(qkey(i.kind, i.symbol))!);
}

// ─── Series para gráficos ───────────────────────────────────────────
const seriesCache = new Map<string, { at: number; v: Point[] }>();

export async function getSeries(symbol: string, kind: MarketKind, range: Range): Promise<Point[]> {
  const k = `${kind}:${symbol}:${range}`;
  const c = seriesCache.get(k);
  if (c && Date.now() - c.at < (range === "1d" ? 300_000 : 1_800_000)) return c.v;
  let v: Point[];
  if (kind === "crypto") {
    const id = await cryptoId(symbol);
    const days = { "1d": 1, "5d": 7, "1m": 30, "6m": 180, "1y": 365 }[range];
    const res = await fetch(`https://api.coingecko.com/api/v3/coins/${id}/market_chart?vs_currency=usd&days=${days}`, { headers: UA, cache: "no-store" });
    const j = (await res.json()) as { prices?: [number, number][] };
    if (!j.prices) throw new MarketError("CoinGecko no devolvió datos (límite de peticiones); reintenta en un minuto.");
    v = j.prices.map(([t, p]) => ({ t, o: p, h: p, l: p, c: p }));
  } else if (kind === "forex" && symbol.toUpperCase() === "USD/DOP") {
    throw new MarketError("La tasa USD/DOP es de referencia diaria: no hay gráfico intradía.");
  } else {
    const s = kind === "future" ? (FUTURE_PROXY[symbol.toUpperCase()]?.etf ?? symbol) : symbol.toUpperCase();
    const [interval, outputsize] = { "1d": ["5min", "90"], "5d": ["30min", "70"], "1m": ["1day", "23"], "6m": ["1day", "130"], "1y": ["1week", "53"] }[range];
    const j = await twelve<{ values?: { datetime: string; open: string; high: string; low: string; close: string; volume?: string }[]; meta?: { exchange_timezone?: string } }>("time_series", { symbol: s, interval, outputsize, timezone: "UTC" }, 1);
    v = (j.values ?? [])
      .map((x) => ({ t: Date.parse(`${x.datetime.replace(" ", "T")}${x.datetime.length > 10 ? "Z" : "T00:00:00Z"}`), o: +x.open, h: +x.high, l: +x.low, c: +x.close, v: x.volume ? +x.volume : undefined }))
      .reverse();
  }
  seriesCache.set(k, { at: Date.now(), v });
  return v;
}

// ─── Búsqueda de símbolos ───────────────────────────────────────────
export async function searchSymbols(q: string): Promise<{ symbol: string; name: string; kind: MarketKind; exchange?: string }[]> {
  const term = q.trim();
  if (term.length < 1) return [];
  const out: { symbol: string; name: string; kind: MarketKind; exchange?: string }[] = [];
  const fut = FUTURE_PROXY[term.toUpperCase()];
  if (fut) out.push({ symbol: term.toUpperCase(), name: `Futuro ${fut.name}`, kind: "future" });
  if (CRYPTO_IDS[term.toUpperCase()]) out.push({ symbol: term.toUpperCase(), name: CRYPTO_IDS[term.toUpperCase()], kind: "crypto" });
  const key = await twelveKey();
  if (key) {
    const res = await fetch(`https://api.twelvedata.com/symbol_search?symbol=${encodeURIComponent(term)}&outputsize=8`, { cache: "no-store" });
    const j = (await res.json().catch(() => ({}))) as { data?: { symbol: string; instrument_name: string; exchange: string; instrument_type: string; country: string }[] };
    for (const d of j.data ?? []) {
      if (d.country && d.country !== "United States" && d.instrument_type !== "Physical Currency") continue;
      out.push({ symbol: d.symbol, name: d.instrument_name, kind: /ETF/i.test(d.instrument_type) ? "etf" : d.instrument_type === "Physical Currency" ? "forex" : "stock", exchange: d.exchange });
    }
  }
  return out.slice(0, 10);
}

// ─── Noticias (Google News RSS) ─────────────────────────────────────
const newsCache = new Map<string, { at: number; v: { title: string; link: string; source: string; at: number }[] }>();
const decode = (s: string) => s.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

export async function getNews(query: string) {
  const c = newsCache.get(query);
  if (c && Date.now() - c.at < 600_000) return c.v;
  const res = await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=es-419&gl=US&ceid=US:es-419`, { headers: UA, cache: "no-store" });
  const xml = await res.text();
  const v = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 12).map((m) => {
    const tag = (t: string) => decode(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`).exec(m[1])?.[1] ?? "");
    return { title: tag("title").replace(/ - [^-]+$/, ""), link: tag("link"), source: tag("source"), at: Date.parse(tag("pubDate")) || 0 };
  });
  newsCache.set(query, { at: Date.now(), v });
  return v;
}
