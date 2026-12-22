import { Download } from "lucide-react";
import { todayLocal } from "@/lib/dates";
import { formatMoney } from "@/lib/billing/money";
import { getBillingSettings } from "@/lib/billing/settings";
import { it1Helper } from "@/lib/finance/data";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MonthPicker, shiftMonth } from "@/components/finance/month-picker";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Impuestos" };

export default async function TaxesPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  if (!(await requirePermission("billing.view"))) return <Forbidden what="Finanzas" />;
  const sp = await searchParams;
  const today = todayLocal();
  // Por defecto el mes anterior: es el que se declara antes del día 20.
  const ym = sp.mes && /^\d{4}-\d{2}$/.test(sp.mes) ? sp.mes : shiftMonth(today.slice(0, 7), -1);
  const [h, settings] = await Promise.all([it1Helper(ym), getBillingSettings()]);
  const rows: [string, number, string?][] = [
    ["Ventas gravadas (sin ITBIS)", h.sales],
    ["ITBIS facturado", h.itbisBilled],
    ["− ITBIS retenido por tus clientes", h.itbisWithheld],
    ["− ITBIS pagado en compras con NCF", h.itbisPaid],
  ];
  return (
    <>
      <PageHeader title="Impuestos" description="Ayuda para el IT-1 y los formatos 606 y 607 de la DGII." actions={<MonthPicker ym={ym} base="/finanzas/impuestos" />} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>IT-1 · ITBIS</CardTitle>
              <CardDescription>
                {h.invoices} facturas emitidas · {h.purchases} compras con NCF
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid gap-2 text-[13px]">
            {rows.map(([l, v]) => (
              <div key={l} className="flex">
                <span className="text-muted-foreground">{l}</span>
                <span className="ml-auto tabular-nums">{formatMoney(v)}</span>
              </div>
            ))}
            <div className="mt-1 flex border-t border-border pt-2 font-semibold">
              <span>{h.due >= 0 ? "ITBIS a pagar (estimado)" : "Saldo a favor (estimado)"}</span>
              <span className="ml-auto tabular-nums">{formatMoney(Math.abs(h.due))}</span>
            </div>
            <div className="flex text-xs text-muted-foreground">
              <span>ISR que te retuvieron (para el IR-1)</span>
              <span className="ml-auto tabular-nums">{formatMoney(h.isrWithheld)}</span>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Es una estimación con lo que hay en Matrix. Confírmala en la Oficina Virtual antes de presentar; el plazo es el día 20 del mes siguiente.</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Formatos de envío</CardTitle>
              <CardDescription>TXT con el formato de la DGII para el RNC {settings.rnc || "(configúralo en e-CF y DGII)"}</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div className="flex items-center gap-3 rounded-lg border border-border p-3">
              <div className="flex-1">
                <p className="text-[13px] font-medium">607 · Ventas</p>
                <p className="text-xs text-muted-foreground">{h.invoices} comprobantes</p>
              </div>
              <Button asChild size="sm" variant="outline">
                <a href={`/api/finanzas/607?mes=${ym}`}>
                  <Download /> Descargar
                </a>
              </Button>
            </div>
            <div className="flex items-center gap-3 rounded-lg border border-border p-3">
              <div className="flex-1">
                <p className="text-[13px] font-medium">606 · Compras</p>
                <p className="text-xs text-muted-foreground">{h.purchases} gastos con NCF y RNC</p>
              </div>
              <Button asChild size="sm" variant="outline">
                <a href={`/api/finanzas/606?mes=${ym}`}>
                  <Download /> Descargar
                </a>
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">Revísalos con la herramienta de pre-validación de la DGII antes de enviarlos. Un mes sin movimientos se declara «en cero» desde la Oficina Virtual.</p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
