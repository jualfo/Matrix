import { requireUser } from "@/lib/auth";
import { studioData } from "@/lib/billing/studio-data";
import { addDays, todayLocal } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { InvoiceStudio } from "@/components/billing/invoice-studio";

export const metadata = { title: "Nueva factura" };

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ cliente?: string; proyecto?: string; tipo?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const data = await studioData();
  const today = todayLocal();
  const client = data.clients.find((c) => c.id === sp.cliente);
  return (
    <>
      <PageHeader title={sp.tipo === "quote" ? "Nueva cotización" : "Nueva factura"} />
      <InvoiceStudio
        clients={data.clients}
        projects={data.projects}
        references={data.references}
        retain={{ itbisPct: data.settings.retainItbisPct, isrPct: data.settings.retainIsrPct }}
        ecfReady={data.ecfReady}
        initial={{
          kind: sp.tipo === "quote" ? "quote" : "invoice",
          clientId: client?.id ?? "",
          projectId: sp.proyecto ?? null,
          issueDate: today,
          dueDate: addDays(today, data.settings.dueDays),
          currency: client?.currency ?? "DOP",
          exchangeRate: 1,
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
