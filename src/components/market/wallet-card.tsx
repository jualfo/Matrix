import Link from "next/link";
import { Wallet } from "lucide-react";
import type { portfolio } from "@/lib/market/portfolio";
import { cn } from "@/lib/utils";

type P = Awaited<ReturnType<typeof portfolio>>;
const usd = (v: number) => v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
const KIND: Record<string, string> = { stock: "Acciones", etf: "ETF", crypto: "Cripto", forex: "Divisas", future: "Futuros" };
const COLORS = ["#22c55e", "#3b82f6", "#f59e0b", "#a855f7", "#ef4444"];

/** Tarjeta de cartera: valor total, ganancia y reparto. */
export function WalletCard({ p }: { p: P }) {
  const t = p.total;
  return (
    <Link href="/mercado/cartera" className="block overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-emerald-500/15 via-card to-card p-5 hover:border-emerald-500/40">
      <div className="flex flex-wrap items-start gap-x-8 gap-y-3">
        <div>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Wallet className="size-3.5" /> Mi cartera
          </p>
          <p className="mt-1 text-3xl font-semibold tabular-nums">{p.rows.length ? usd(t.value) : "—"}</p>
          {t.valueDop != null && p.rows.length > 0 && <p className="text-xs tabular-nums text-muted-foreground">≈ RD$ {Math.round(t.valueDop).toLocaleString("es-DO")}</p>}
        </div>
        {p.rows.length > 0 ? (
          <>
            <div>
              <p className="text-xs text-muted-foreground">Hoy</p>
              <p className={cn("mt-1 text-lg font-medium tabular-nums", t.day >= 0 ? "text-success" : "text-destructive")}>
                {t.day >= 0 ? "+" : ""}
                {usd(t.day)} <span className="text-xs">({t.dayPct >= 0 ? "+" : ""}{t.dayPct.toFixed(2)}%)</span>
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Ganancia total</p>
              <p className={cn("mt-1 text-lg font-medium tabular-nums", t.pnl >= 0 ? "text-success" : "text-destructive")}>
                {t.pnl >= 0 ? "+" : ""}
                {usd(t.pnl)} <span className="text-xs">({t.pnlPct >= 0 ? "+" : ""}{t.pnlPct.toFixed(2)}%)</span>
              </p>
            </div>
            <div className="min-w-48 flex-1">
              <div className="flex h-2 overflow-hidden rounded-full bg-muted">
                {p.allocation.map((a, i) => (
                  <div key={a.kind} style={{ width: `${a.pct}%`, background: COLORS[i % COLORS.length] }} />
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                {p.allocation.map((a, i) => (
                  <span key={a.kind} className="flex items-center gap-1">
                    <span className="size-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                    {KIND[a.kind] ?? a.kind} {a.pct.toFixed(0)}%
                  </span>
                ))}
              </div>
            </div>
          </>
        ) : (
          <p className="self-center text-sm text-muted-foreground">Añade tus posiciones para ver su valor y ganancia con precios actuales.</p>
        )}
      </div>
      {t.missing > 0 && <p className="mt-2 text-[11px] text-warning">{t.missing} posición(es) sin precio ahora mismo.</p>}
    </Link>
  );
}
