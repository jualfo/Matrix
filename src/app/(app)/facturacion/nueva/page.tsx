import { requireUser } from "@/lib/auth";
import { studioData } from "@/lib/billing/studio-data";
import { invoiceRate } from "@/lib/billing/fx";
import { addDays, todayLocal } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { InvoiceStudio } from "@/components/billing/invoice-studio";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Nueva factura" };

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ cliente?: string; proyecto?: string; tipo?: string }> }) {
  if (!(await requirePermission("billing.view"))) return <Forbidden what="Facturación" />;
  await requireUser();
  const sp = await searchParams;
  const data = await studioData();
  const today = todayLocal();
  const client = data.clients.find((c) => c.id === sp.cliente);
  // La tasa del Banco Central de hoy, lista por si la factura es en dólares.
  const fx = await invoiceRate(today).catch(() => null);
  return (
    <>
      <PageHeader title={sp.tipo === "quote" ? "Nueva cotización" : "Nueva factura"} />
      <InvoiceStudio
        clients={data.clients}
        projects={data.projects}
        references={data.references}
        retain={{ itbisPct: data.settings.retainItbisPct, isrPct: data.settings.retainIsrPct }}
        ecfReady={data.ecfReady}
        fx={fx ? { day: fx.day, sell: fx.sell } : null}
        initial={{
          kind: sp.tipo === "quote" ? "quote" : "invoice",
          clientId: client?.id ?? "",
          projectId: sp.proyecto ?? null,
          issueDate: today,
          dueDate: addDays(today, data.settings.dueDays),
          currency: client?.currency ?? "DOP",
          exchangeRate: fx?.sell,
          exchangeRateManual: false,
          ecfType: "31",
          notes: "",
          terms: data.settings.defaultTerms,
          paymentInfo: data.settings.paymentInfo,
          reminders: true,
          lines: [{ description: "", kind: "service", quantity: 1, unitPrice: 0, discount: 0, itbisRate: 18 }],
        }}
      />
    </>
  );
}
