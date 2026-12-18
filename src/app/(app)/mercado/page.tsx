import { requireUser } from "@/lib/auth";
import type { MarketKind } from "@/db/schema";
import { twelveKey } from "@/lib/market/data";
import { portfolio, watchlist } from "@/lib/market/portfolio";
import { PageHeader } from "@/components/ui/page-header";
import { MarketTerminal } from "@/components/market/terminal";
import { WalletCard } from "@/components/market/wallet-card";

export const metadata = { title: "Mercado" };

export default async function MarketPage({ searchParams }: { searchParams: Promise<{ s?: string; k?: string }> }) {
  const { user } = await requireUser();
  const sp = await searchParams;
  const [items, p, key] = await Promise.all([watchlist(user.id), portfolio(user.id), twelveKey()]);
  const kinds: MarketKind[] = ["stock", "etf", "crypto", "forex", "future"];
  const initial = sp.s && kinds.includes(sp.k as MarketKind) ? { s: sp.s, k: sp.k as MarketKind } : undefined;
  return (
    <>
      <PageHeader title="Mercado" description="Precios con hasta unos minutos de retraso. Los futuros se siguen con su ETF equivalente." />
      <div className="grid gap-4">
        <WalletCard p={p} />
        <MarketTerminal items={items.map((w) => ({ id: w.id, symbol: w.symbol, kind: w.kind, name: w.name }))} initial={initial} connected={!!key} />
      </div>
    </>
  );
}
