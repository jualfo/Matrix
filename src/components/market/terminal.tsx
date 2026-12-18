"use client";
import { DeleteForm } from "@/components/ui/confirm-delete";
import { useActionState, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bell, Loader2, Plus, Search, Trash2, Wallet } from "lucide-react";
import type { MarketKind } from "@/db/schema";
import { addWatch, removeWatch, saveHolding, saveMarketAlert, type MarketState } from "@/lib/actions/market";
import { cn } from "@/lib/utils";
import { PriceChart } from "./price-chart";
import { Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";

type W = { id: string; symbol: string; kind: MarketKind; name: string | null };
type Q = { symbol: string; kind: MarketKind; name: string; price: number | null; change: number | null; changePct: number | null; currency: string; open?: number | null; high?: number | null; low?: number | null; prevClose?: number | null; volume?: number | null; isOpen?: boolean | null; at: number | null; via?: string; error?: string };
type Pt = { t: number; o: number; h: number; l: number; c: number; v?: number };
type News = { title: string; link: string; source: string; at: number };

const KIND_LABEL: Record<MarketKind, string> = { stock: "Acción", etf: "ETF", crypto: "Cripto", forex: "Divisa", future: "Futuro" };
const GROUPS: { title: string; kinds: MarketKind[] }[] = [
  { title: "Acciones y ETF", kinds: ["stock", "etf"] },
  { title: "Futuros", kinds: ["future"] },
  { title: "Cripto", kinds: ["crypto"] },
  { title: "Divisas", kinds: ["forex"] },
];
const RANGES = [
  ["1d", "1D"],
  ["5d", "5D"],
  ["1m", "1M"],
  ["6m", "6M"],
  ["1y", "1A"],
] as const;

const fmt = (v: number | null | undefined, d = 2) => (v == null ? "—" : v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: v < 10 && d === 2 ? 4 : d }));
const pct = (v: number | null | undefined) => (v == null ? "—" : `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`);
const big = (v: number | null | undefined) => (v == null ? "—" : Intl.NumberFormat("es-DO", { notation: "compact", maximumFractionDigits: 1 }).format(v));
const key = (w: { kind: string; symbol: string }) => `${w.kind}:${w.symbol}`;

export function MarketTerminal({ items, initial, connected }: { items: W[]; initial?: { s: string; k: MarketKind }; connected: boolean }) {
  const [quotes, setQuotes] = useState<Record<string, Q>>({});
  const [sel, setSel] = useState<{ symbol: string; kind: MarketKind }>(initial ? { symbol: initial.s, kind: initial.k } : items[0] ?? { symbol: "BTC", kind: "crypto" });
  const [range, setRange] = useState<string>("1d");
  const [series, setSeries] = useState<{ k: string; pts: Pt[]; error?: string } | null>(null);
  const [news, setNews] = useState<{ q: string; items: News[] } | null>(null);
  const [tab, setTab] = useState<"news" | "alert" | "buy">("news");

  const loadQuotes = useCallback(async () => {
    const list = [...items, ...(items.some((i) => key(i) === key(sel)) ? [] : [sel])];
    if (!list.length) return;
    const res = await fetch(`/api/market/quotes?q=${encodeURIComponent(list.map((i) => key(i)).join(","))}`, { cache: "no-store" });
    if (!res.ok) return;
    const arr = (await res.json()) as Q[];
    setQuotes(Object.fromEntries(arr.map((q, i) => [key(list[i]), q])));
  }, [items, sel]);

  useEffect(() => {
    const first = setTimeout(loadQuotes, 0);
    const t = setInterval(() => document.visibilityState === "visible" && void loadQuotes(), 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [loadQuotes]);

  const sk = `${key(sel)}:${range}`;
  useEffect(() => {
    let alive = true;
    fetch(`/api/market/series?s=${encodeURIComponent(sel.symbol)}&k=${sel.kind}&r=${range}`)
      .then(async (r) => {
        const j = await r.json();
        if (alive) setSeries(r.ok ? { k: sk, pts: j } : { k: sk, pts: [], error: j.error });
      })
      .catch(() => alive && setSeries({ k: sk, pts: [], error: "No se pudo cargar" }));
    return () => {
      alive = false;
    };
  }, [sel, range, sk]);

  const q = quotes[key(sel)];
  const newsQ = sel.kind === "crypto" ? `${q?.name ?? sel.symbol} cripto` : sel.kind === "forex" ? sel.symbol.replace("/", " ") : sel.kind === "future" ? `${q?.name?.split(" (")[0] ?? sel.symbol} mercado` : `${sel.symbol} acciones`;
  useEffect(() => {
    let alive = true;
    fetch(`/api/market/news?q=${encodeURIComponent(newsQ)}`)
      .then((r) => r.json())
      .then((j) => alive && setNews({ q: newsQ, items: j }))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [newsQ]);

  const pts = series?.k === sk ? series.pts : null;
  const up = pts && pts.length > 1 ? pts[pts.length - 1].c >= pts[0].c : (q?.change ?? 0) >= 0;
  const rangeChange = pts && pts.length > 1 ? ((pts[pts.length - 1].c - pts[0].c) / pts[0].c) * 100 : null;

  return (
    <div className="grid gap-4 lg:grid-cols-[19rem_1fr]">
      {/* Watchlist */}
      <aside className="grid content-start gap-3">
        <SymbolSearch />
        {GROUPS.map((g) => {
          const rows = items.filter((i) => g.kinds.includes(i.kind));
          if (!rows.length) return null;
          return (
            <section key={g.title} className="overflow-hidden rounded-xl border border-border bg-card">
              <p className="border-b border-border px-3 py-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{g.title}</p>
              {rows.map((w) => {
                const x = quotes[key(w)];
                const active = key(w) === key(sel);
                return (
                  <div key={w.id} className={cn("group flex items-center gap-2 border-b border-border/50 px-3 py-2 last:border-0", active && "bg-accent")}>
                    <button onClick={() => setSel({ symbol: w.symbol, kind: w.kind })} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-semibold">{w.symbol}</span>
                        <span className="block truncate text-[11px] text-muted-foreground">{w.name ?? x?.name ?? KIND_LABEL[w.kind]}</span>
                      </span>
                      <span className="text-right tabular-nums">
                        <span className="block text-[13px]">{x ? fmt(x.price) : <Loader2 className="inline size-3 animate-spin" />}</span>
                        <span className={cn("block text-[11px]", (x?.changePct ?? 0) >= 0 ? "text-success" : "text-destructive")}>{x?.error && x.price == null ? "—" : pct(x?.changePct)}</span>
                      </span>
                    </button>
                    <DeleteForm title="Quitar del seguimiento" action={removeWatch} className="hidden group-hover:block">
                      <input type="hidden" name="id" value={w.id} />
                      <button className="rounded p-1 text-muted-foreground hover:text-destructive" aria-label={`Quitar ${w.symbol}`}>
                        <Trash2 className="size-3.5" />
                      </button>
                    </DeleteForm>
                  </div>
                );
              })}
            </section>
          );
        })}
        {!connected && <p className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs text-warning">Acciones, ETF, futuros y divisas necesitan tu llave gratis de Twelve Data (Mercado › Ajustes). Cripto y USD/DOP ya funcionan.</p>}
      </aside>

      {/* Detalle */}
      <section className="grid min-w-0 content-start gap-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">
                {KIND_LABEL[sel.kind]}
                {q?.via ? ` · ${q.via}` : ""}
                {q?.isOpen != null && sel.kind !== "crypto" ? ` · ${q.isOpen ? "Mercado abierto" : "Mercado cerrado"}` : ""}
              </p>
              <h2 className="truncate text-xl font-semibold">
                {sel.symbol} <span className="text-sm font-normal text-muted-foreground">{q?.name}</span>
              </h2>
            </div>
            <div className="ml-auto text-right">
              <p className="text-3xl font-semibold tabular-nums">
                {fmt(q?.price)} <span className="text-sm font-normal text-muted-foreground">{q?.currency}</span>
              </p>
              <p className={cn("text-sm tabular-nums", (q?.changePct ?? 0) >= 0 ? "text-success" : "text-destructive")}>
                {q?.change != null ? `${q.change >= 0 ? "+" : ""}${fmt(q.change)}` : ""} {pct(q?.changePct)} hoy
              </p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-1">
            {RANGES.map(([r, l]) => (
              <button key={r} onClick={() => setRange(r)} className={cn("rounded-md px-2.5 py-1 text-xs", range === r ? "bg-accent font-medium" : "text-muted-foreground hover:bg-accent/50")}>
                {l}
              </button>
            ))}
            {rangeChange != null && <span className={cn("ml-auto text-xs tabular-nums", rangeChange >= 0 ? "text-success" : "text-destructive")}>{pct(rangeChange)} en el periodo</span>}
          </div>
          <div className="mt-2 min-h-64">
            {pts ? (
              series?.error ? (
                <p className="grid h-64 place-items-center text-sm text-muted-foreground">{series.error}</p>
              ) : (
                <PriceChart points={pts} up={up} range={range} currency={q?.currency ?? "USD"} />
              )
            ) : (
              <div className="grid h-64 place-items-center">
                <Loader2 className="size-5 animate-spin text-muted-foreground" />
              </div>
            )}
          </div>
          <dl className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,6rem),1fr))] gap-x-3 gap-y-2 text-xs wrap-anywhere">
            {[
              ["Apertura", fmt(q?.open)],
              ["Máximo", fmt(q?.high)],
              ["Mínimo", fmt(q?.low)],
              ["Cierre ant.", fmt(q?.prevClose)],
              ["Volumen", big(q?.volume)],
            ].map(([k, v]) => (
              <div key={k} className="min-w-0">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          {q?.error && <p className="mt-2 text-xs text-warning">{q.error}</p>}
        </div>

        <div className="rounded-xl border border-border bg-card">
          <div className="flex gap-1 border-b border-border p-2 text-xs">
            {(
              [
                ["news", "Noticias"],
                ["alert", "Alerta de precio"],
                ["buy", "Añadir a mi cartera"],
              ] as const
            ).map(([k, l]) => (
              <button key={k} onClick={() => setTab(k)} className={cn("rounded-md px-3 py-1.5", tab === k ? "bg-accent font-medium" : "text-muted-foreground hover:bg-accent/50")}>
                {k === "alert" && <Bell className="mr-1 inline size-3.5" />}
                {k === "buy" && <Wallet className="mr-1 inline size-3.5" />}
                {l}
              </button>
            ))}
          </div>
          <div className="p-3">
            {tab === "news" && (
              <ul className="grid gap-2">
                {(news?.q === newsQ ? news.items : []).map((n) => (
                  <li key={n.link}>
                    <a href={n.link} target="_blank" rel="noreferrer" className="block rounded-md p-1.5 hover:bg-accent/50">
                      <span className="block text-[13px]">{n.title}</span>
                      <span className="text-[11px] text-muted-foreground">
                        {n.source}
                        {n.at ? ` · ${new Date(n.at).toLocaleString("es-DO", { timeZone: "America/Santo_Domingo", dateStyle: "short", timeStyle: "short" })}` : ""}
                      </span>
                    </a>
                  </li>
                ))}
                {news?.q === newsQ && !news.items.length && <li className="text-xs text-muted-foreground">Sin noticias recientes.</li>}
                {news?.q !== newsQ && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
              </ul>
            )}
            {tab === "alert" && <AlertForm symbol={sel.symbol} kind={sel.kind} price={q?.price ?? null} />}
            {tab === "buy" && <QuickHolding symbol={sel.symbol} kind={sel.kind} name={q?.name ?? null} price={q?.price ?? null} currency={q?.currency ?? "USD"} />}
          </div>
        </div>
      </section>
    </div>
  );
}

function SymbolSearch() {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<{ symbol: string; name: string; kind: MarketKind; exchange?: string }[]>([]);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (q.trim().length < 1) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      const r = await fetch(`/api/market/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal }).catch(() => null);
      if (r?.ok) setRes(await r.json());
    }, 300);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);
  const kinds: MarketKind[] = ["stock", "etf", "crypto", "forex", "future"];
  return (
    <div ref={box} className="relative">
      <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Añadir: AAPL, BTC, EUR/USD, ES…" className="h-9 w-full rounded-md border border-input bg-transparent pl-9 pr-3 text-sm" />
      {q.trim() && (
        <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border border-border bg-popover shadow-xl">
          {res.map((r) => (
            <form key={`${r.kind}${r.symbol}${r.exchange}`} action={addWatch} onSubmit={() => setQ("")}>
              <input type="hidden" name="symbol" value={r.symbol} />
              <input type="hidden" name="kind" value={r.kind} />
              <input type="hidden" name="name" value={r.name.slice(0, 120)} />
              <button className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-accent">
                <Plus className="size-3.5 text-muted-foreground" />
                <span className="text-[13px] font-medium">{r.symbol}</span>
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{r.name}</span>
                <span className="text-[10px] text-muted-foreground">{KIND_LABEL[r.kind]}</span>
              </button>
            </form>
          ))}
          <form action={addWatch} onSubmit={() => setQ("")} className="flex items-center gap-2 border-t border-border p-2">
            <input type="hidden" name="symbol" value={q.trim()} />
            <select name="kind" className="h-7 rounded border border-border bg-background px-1 text-xs" defaultValue="stock">
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k]}
                </option>
              ))}
            </select>
            <button className="text-xs text-muted-foreground hover:text-foreground">Añadir «{q.trim().toUpperCase()}» tal cual</button>
          </form>
        </div>
      )}
    </div>
  );
}

function AlertForm({ symbol, kind, price }: { symbol: string; kind: MarketKind; price: number | null }) {
  const [state, action] = useActionState<MarketState, FormData>(saveMarketAlert, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2" key={symbol}>
      <input type="hidden" name="symbol" value={symbol} />
      <input type="hidden" name="kind" value={kind} />
      <span className="pb-2 text-sm">Avísame cuando {symbol}</span>
      <Select name="op" defaultValue="above" className="w-32">
        <option value="above">suba de</option>
        <option value="below">baje de</option>
      </Select>
      <Input name="price" type="number" step="any" defaultValue={price ?? ""} className="w-36" required />
      <Input name="note" placeholder="Nota (opcional)" className="w-48" />
      <SubmitButton size="sm">Crear alerta</SubmitButton>
      {state?.error && <p className="w-full text-xs text-destructive">{state.error}</p>}
      {state?.info && <p className="w-full text-xs text-success">{state.info} Te llega a Matrix y a Claude.</p>}
    </form>
  );
}

function QuickHolding({ symbol, kind, name, price, currency }: { symbol: string; kind: MarketKind; name: string | null; price: number | null; currency: string }) {
  const [state, action] = useActionState<MarketState, FormData>(saveHolding, undefined);
  const total = useMemo(() => price, [price]);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2" key={symbol}>
      <input type="hidden" name="symbol" value={symbol} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="name" value={name ?? ""} />
      <input type="hidden" name="currency" value={currency === "DOP" ? "DOP" : "USD"} />
      <label className="grid gap-1 text-xs">
        Cantidad
        <Input name="quantity" type="number" step="any" min="0" required className="w-32" />
      </label>
      <label className="grid gap-1 text-xs">
        Precio medio de compra
        <Input name="avgCost" type="number" step="any" min="0" defaultValue={total ?? ""} required className="w-40" />
      </label>
      <label className="grid gap-1 text-xs">
        Cuenta
        <Input name="account" placeholder="Bróker o wallet" className="w-40" />
      </label>
      <SubmitButton size="sm">Añadir</SubmitButton>
      {state?.error && <p className="w-full text-xs text-destructive">{state.error}</p>}
      {state?.ok && <p className="w-full text-xs text-success">Añadido a tu cartera.</p>}
    </form>
  );
}
