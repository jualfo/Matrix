import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { invoiceWithLines } from "@/lib/billing/queries";
import { studioData } from "@/lib/billing/studio-data";
import { PageHeader } from "@/components/ui/page-header";
import { InvoiceStudio } from "@/components/billing/invoice-studio";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export default async function EditInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await requirePermission("billing.view"))) return <Forbidden what="Facturación" />;
  await requireUser();
  const id = (await params).id;
  const [data, lookups] = await Promise.all([invoiceWithLines(id), studioData()]);
  if (!data) notFound();
  if (data.inv.status !== "draft") redirect(`/facturacion/${id}`);
  const { inv, lines } = data;
  return (
    <>
      <PageHeader title={`${inv.kind === "quote" ? "Cotización" : "Factura"} ${inv.number} · borrador`} />
      <InvoiceStudio
        clients={lookups.clients}
        projects={lookups.projects}
        references={lookups.references.filter((r) => r.id !== id)}
        retain={{ itbisPct: lookups.settings.retainItbisPct, isrPct: lookups.settings.retainIsrPct }}
        ecfReady={lookups.ecfReady}
        fx={inv.exchangeRateDate ? { day: inv.exchangeRateDate, sell: inv.exchangeRate } : null}
        initial={{
          id: inv.id,
          kind: inv.kind,
          clientId: inv.clientId,
          projectId: inv.projectId,
          issueDate: inv.issueDate,
          dueDate: inv.dueDate,
          currency: inv.currency,
          exchangeRate: inv.exchangeRate,
          exchangeRateManual: inv.currency === "USD" && !inv.exchangeRateDate,
          ecfType: inv.ecfType,
          notes: inv.notes,
          terms: inv.terms,
          paymentInfo: inv.paymentInfo,
          reminders: inv.reminders,
          referenceId: inv.referenceId,
          modificationCode: inv.modificationCode,
          modificationReason: inv.modificationReason,
          lines: lines.map((l) => ({ description: l.description, kind: l.kind, quantity: l.quantity, unitPrice: l.unitPrice, discount: l.discount, itbisRate: l.itbisRate })),
        }}
      />
    </>
  );
}
