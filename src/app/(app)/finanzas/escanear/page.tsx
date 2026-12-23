import { todayLocal } from "@/lib/dates";
import { entryFormOptions } from "@/lib/finance/data";
import { PageHeader } from "@/components/ui/page-header";
import { ReceiptScanner } from "@/components/finance/receipt-scanner";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Escanear factura o recibo" };

export default async function ScanPage({ searchParams }: { searchParams: Promise<{ pendiente?: string }> }) {
  if (!(await requirePermission("billing.view"))) return <Forbidden what="Finanzas" />;
  const opts = await entryFormOptions();
  return (
    <>
      <PageHeader
        title="Escanear factura o recibo"
        description="Sube una foto o un PDF. Claude (con tu plan) lee el proveedor, RNC, NCF, fecha, ITBIS y total; tú revisas cada dato y decides si es gasto del negocio o de la casa."
      />
      <ReceiptScanner opts={opts} today={todayLocal()} pendingDefault={(await searchParams).pendiente === "1"} />
    </>
  );
}
