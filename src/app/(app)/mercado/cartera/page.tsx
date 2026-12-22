import { DeleteForm } from "@/components/ui/confirm-delete";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { deleteHolding } from "@/lib/actions/market";
import { portfolio } from "@/lib/market/portfolio";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { WalletCard } from "@/components/market/wallet-card";
import { HoldingForm } from "@/components/market/holding-form";
import { cn } from "@/lib/utils";
import { DataTable } from "@/components/ui/table";

export const metadata = { title: "Mi cartera" };
const usd = (v: number | null) => (v == null ? "—" : v.toLocaleString("en-US", { style: "currency", currency: "USD" }));

export default async function PortfolioPage() {
  const { user } = await requireUser();
  const p = await portfolio(user.id);
  return (
    <>
      <PageHeader title="Mi cartera" description="Tus posiciones anotadas a mano, valoradas con el precio actual (en USD; los importes en pesos se convierten con la tasa del día)." />
      <div className="grid gap-4">
        <WalletCard p={p} />
        <Card>
          <CardHeader>
            <CardTitle>Añadir posición</CardTitle>
          </CardHeader>
          <CardContent>
            <HoldingForm />
          </CardContent>
        </Card>
        <Card className="overflow-x-auto">
          <DataTable minWidth={720}>
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b border-border">
                <th className="p-3 font-normal">Activo</th>
                <th className="p-3 text-right font-normal">Cantidad</th>
                <th className="p-3 text-right font-normal">Costo medio</th>
                <th className="p-3 text-right font-normal">Precio</th>
                <th className="p-3 text-right font-normal">Valor</th>
                <th className="p-3 text-right font-normal">Hoy</th>
                <th className="p-3 text-right font-normal">Ganancia</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {p.rows.map((r) => (
                <tr key={r.id} className="border-b border-border/60 last:border-0">
                  <td className="p-3">
                    <Link href={`/mercado?s=${encodeURIComponent(r.symbol)}&k=${r.kind}`} className="font-medium hover:underline">
                      {r.symbol}
                    </Link>
                    <span className="block text-xs text-muted-foreground">
                      {r.name}
                      {r.account ? ` · ${r.account}` : ""}
                    </span>
                  </td>
                  <td className="p-3 text-right tabular-nums">{r.quantity.toLocaleString("en-US", { maximumFractionDigits: 8 })}</td>
                  <td className="p-3 text-right tabular-nums">
                    {r.avgCost.toLocaleString("en-US", { maximumFractionDigits: 4 })} {r.currency}
                  </td>
                  <td className="p-3 text-right tabular-nums">{r.price?.toLocaleString("en-US", { maximumFractionDigits: 4 }) ?? "—"}</td>
                  <td className="p-3 text-right tabular-nums">{usd(r.value)}</td>
                  <td className={cn("p-3 text-right tabular-nums", (r.dayChange ?? 0) >= 0 ? "text-success" : "text-destructive")}>{r.dayChange == null ? "—" : `${r.dayChange >= 0 ? "+" : ""}${usd(r.dayChange)}`}</td>
                  <td className={cn("p-3 text-right tabular-nums", (r.pnl ?? 0) >= 0 ? "text-success" : "text-destructive")}>
                    {r.pnl == null ? "—" : `${r.pnl >= 0 ? "+" : ""}${usd(r.pnl)}`}
                    {r.pnlPct != null && <span className="block text-[11px]">{r.pnlPct >= 0 ? "+" : ""}{r.pnlPct.toFixed(2)}%</span>}
                  </td>
                  <td className="p-3 text-right">
                    <DeleteForm title="Eliminar posición" action={deleteHolding}>
                      <input type="hidden" name="id" value={r.id} />
                      <Button size="sm" variant="ghost" className="text-muted-foreground">
                        Quitar
                      </Button>
                    </DeleteForm>
                  </td>
                </tr>
              ))}
              {!p.rows.length && (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-sm text-muted-foreground">
                    Aún no tienes posiciones.
                  </td>
                </tr>
              )}
            </tbody>
          </DataTable>
        </Card>
      </div>
    </>
  );
}
