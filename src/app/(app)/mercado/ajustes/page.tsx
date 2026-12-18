import { requireUser } from "@/lib/auth";
import { twelveKey } from "@/lib/market/data";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TwelveConnect } from "@/components/market/connect";

export const metadata = { title: "Ajustes de Mercado" };

export default async function MarketSettings() {
  await requireUser();
  const key = await twelveKey();
  return (
    <>
      <PageHeader title="Ajustes de Mercado" />
      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Datos de acciones, ETF y divisas</CardTitle>
          </CardHeader>
          <CardContent>
            <TwelveConnect connected={!!key} />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="grid gap-1 pt-5 text-xs text-muted-foreground">
            <p>Cripto: CoinGecko, sin llave. Tasa USD/DOP: referencia diaria, sin llave. Noticias: Google Noticias.</p>
            <p>Futuros (ES, NQ, CL, GC…): las fuentes gratis no dan datos de CME; Matrix muestra su ETF equivalente (SPY, QQQ, USO, GLD) y lo indica.</p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
