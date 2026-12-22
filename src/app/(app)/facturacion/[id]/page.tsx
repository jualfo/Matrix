import { DeleteForm } from "@/components/ui/confirm-delete";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq, inArray } from "drizzle-orm";
import { Copy, Download, FileCode2, FileMinus, Pencil, Trash2, Receipt } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { copyInvoice, deleteDraft, deletePayment, voidInvoice } from "@/lib/actions/billing";
import { invoiceWithLines, isOverdue } from "@/lib/billing/queries";
import { computeTotals, formatMoney, round2 } from "@/lib/billing/money";
import { ECF_LABELS } from "@/lib/billing/ecf-xml";
import { formatTaxId } from "@/lib/billing/tax-id";
import { getBillingSettings } from "@/lib/billing/settings";
import { mailAccountsFor } from "@/lib/mail";
import { todayLocal } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EcfBadge, InvoiceStatusBadge } from "@/components/billing/badges";
import { CheckEcfButton, EmailDialog, InvoiceDetailsDialog, IssueButton, PaymentDialog } from "@/components/billing/invoice-actions";
import { formatDate } from "@/lib/utils";
import { DataTable } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  if (!(await requirePermission("billing.view"))) return <Forbidden what="Facturación" />;
  const { user } = await requireUser();
  const id = (await params).id;
  const { error } = await searchParams;
  const data = await invoiceWithLines(id);
  if (!data?.client) notFound();
  const { inv, lines, client, payments } = data;
  const [s, accounts, project, ref, projects] = await Promise.all([
    getBillingSettings(),
    mailAccountsFor(user.id),
    inv.projectId ? db().select().from(schema.projects).where(eq(schema.projects.id, inv.projectId)).limit(1) : Promise.resolve([]),
    inv.referenceId ? db().select().from(schema.invoices).where(eq(schema.invoices.id, inv.referenceId)).limit(1) : Promise.resolve([]),
    db().select({ id: schema.projects.id, name: schema.projects.name }).from(schema.projects).where(inArray(schema.projects.status, ["active", "paused", "done"])).orderBy(asc(schema.projects.name)),
  ]);
  const today = todayLocal();
  const t = computeTotals(
    lines.map((l) => ({ description: l.description, kind: l.kind, quantity: l.quantity, unitPrice: l.unitPrice, discount: l.discount, itbisRate: l.itbisRate })),
    { withholds: client.withholds && inv.kind === "invoice", itbisPct: s.retainItbisPct, isrPct: s.retainIsrPct },
  );
  // Una factura emitida conserva las retenciones con las que se registró (aunque cambie el % en Ajustes).
  if (inv.kind === "invoice" && inv.status !== "draft") {
    t.itbisWithheld = inv.itbisWithheld;
    t.isrWithheld = inv.isrWithheld;
    t.netToReceive = round2(t.total - inv.itbisWithheld - inv.isrWithheld);
  }
  const pending = round2(Math.max(0, t.netToReceive - inv.amountPaid));
  const money = (n: number) => formatMoney(n, inv.currency);
  const label = inv.encf ?? `${inv.kind === "quote" ? "Cotización" : "Factura"} ${String(inv.number).padStart(5, "0")}`;
  const isDraft = inv.status === "draft";
  const ecfDone = ["accepted", "conditional"].includes(inv.ecfStatus);

  return (
    <>
      <PageHeader
        title={label}
        description={`${client.name}${inv.ecfType ? ` · E${inv.ecfType} ${ECF_LABELS[inv.ecfType]}` : ""}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <InvoiceStatusBadge status={inv.status} kind={inv.kind} overdue={isOverdue(inv, today)} />
            <EcfBadge status={inv.ecfStatus} />
          </div>
        }
      />
      {error && <p className="mb-4 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}
      {inv.ecfMessages && inv.ecfMessages.length > 0 && (
        <div className="mb-4 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs">
          <p className="mb-1 font-medium">Respuesta de la DGII</p>
          {inv.ecfMessages.map((m, i) => (
            <p key={i} className="text-muted-foreground">
              {m.codigo != null && <span className="font-mono">[{m.codigo}] </span>}
              {m.valor}
            </p>
          ))}
        </div>
      )}
      <div className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap [&>*]:min-w-0 max-sm:[&_a]:w-full max-sm:[&_button]:w-full max-sm:[&_button]:justify-center max-sm:[&_a]:justify-center max-sm:[&_button]:border max-sm:[&_button]:border-border">
        {isDraft && (
          <>
            <Button asChild variant="outline">
              <Link href={`/facturacion/${inv.id}/editar`}>
                <Pencil /> Editar
              </Link>
            </Button>
            {inv.kind === "invoice" && <IssueButton id={inv.id} ecf={!!inv.ecfType} />}
          </>
        )}
        {!isDraft && (
          <InvoiceDetailsDialog
            inv={{ id: inv.id, encf: inv.encf, projectId: inv.projectId, notes: inv.notes, terms: inv.terms, paymentInfo: inv.paymentInfo, reminders: inv.reminders, dueDate: inv.dueDate, issueDate: inv.issueDate, kind: inv.kind }}
            projects={projects}
          />
        )}
        {!isDraft && inv.ecfType && ["error"].includes(inv.ecfStatus) && <IssueButton id={inv.id} ecf />}
        {inv.trackId && !ecfDone && inv.ecfStatus !== "rejected" && <CheckEcfButton id={inv.id} />}
        <Button asChild variant="outline">
          <a href={`/api/facturacion/${inv.id}/pdf`} target="_blank" rel="noreferrer">
            <Download /> PDF
          </a>
        </Button>
        <Button asChild variant="outline">
          <a href={`/api/facturacion/${inv.id}/pdf?formato=termica`} target="_blank" rel="noreferrer">
            <Receipt /> Térmica 80 mm
          </a>
        </Button>
        {inv.signedXml && (
          <Button asChild variant="outline">
            <a href={`/api/facturacion/${inv.id}/xml`}>
              <FileCode2 /> XML firmado
            </a>
          </Button>
        )}
        <EmailDialog
          id={inv.id}
          to={client.email ?? ""}
          cc={client.ccEmails ?? ""}
          subject={`${label} — ${s.nombreComercial || s.razonSocial}`}
          body={`Hola${client.contactName ? ` ${client.contactName}` : ""},\n\nAdjunto ${inv.kind === "quote" ? "la cotización" : "la factura"} ${label} por ${money(t.total)}.${inv.dueDate ? `\nFecha de vencimiento: ${formatDate(inv.dueDate)}.` : ""}\n\nGracias,\n${s.nombreComercial || s.razonSocial}`}
          accounts={accounts.map((a) => ({ id: a.id, email: a.email, isDefault: a.isDefault }))}
        />
        {inv.status === "issued" && inv.kind === "invoice" && <PaymentDialog invoiceId={inv.id} pending={pending} currency={inv.currency} today={today} />}
        <form action={copyInvoice}>
          <input type="hidden" name="id" value={inv.id} />
          <input type="hidden" name="as" value={inv.kind === "quote" ? "invoice" : "invoice"} />
          <Button variant="ghost">
            <Copy /> {inv.kind === "quote" ? "Convertir en factura" : "Duplicar"}
          </Button>
        </form>
        {inv.encf && inv.ecfType !== "34" && ecfDone && (
          <form action={copyInvoice}>
            <input type="hidden" name="id" value={inv.id} />
            <input type="hidden" name="as" value="credit" />
            <Button variant="ghost">
              <FileMinus /> Nota de crédito
            </Button>
          </form>
        )}
        {!inv.encf && inv.status === "issued" && (
          <form action={voidInvoice}>
            <input type="hidden" name="id" value={inv.id} />
            <Button variant="ghost" className="text-destructive">
              Anular
            </Button>
          </form>
        )}
        {isDraft && !inv.encf && (
          <DeleteForm title="Eliminar borrador" action={deleteDraft}>
            <input type="hidden" name="id" value={inv.id} />
            <Button variant="ghost" className="text-destructive">
              <Trash2 /> Borrar
            </Button>
          </DeleteForm>
        )}
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card className="min-w-0">
          <CardContent className="grid min-w-0 gap-5 pt-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <Info label="Cliente">
                <Link href={`/facturacion/clientes/${client.id}`} className="hover:underline">
                  {client.name}
                </Link>
                {client.rnc && <span className="block text-xs text-muted-foreground">{client.rnc.length === 11 ? "Cédula" : "RNC"} {formatTaxId(client.rnc)}</span>}
              </Info>
              <Info label="Fechas">
                Emitida {formatDate(inv.issueDate)}
                {inv.dueDate && <span className="block text-xs text-muted-foreground">Vence {formatDate(inv.dueDate)}</span>}
              </Info>
              <Info label="Proyecto">
                {project[0] ? (
                  <Link href={`/proyectos/${project[0].slug}`} className="hover:underline">
                    {project[0].name}
                  </Link>
                ) : (
                  "—"
                )}
                {ref[0] && <span className="block text-xs text-muted-foreground">Modifica {ref[0].encf}</span>}
              </Info>
            </div>
            {/* Móvil: cada línea como tarjeta */}
            <ul className="grid gap-2 sm:hidden">
              {lines.map((l, i) => (
                <li key={l.id} className="rounded-lg border border-border p-3 text-[13px]">
                  <p className="font-medium wrap-anywhere">{l.description}</p>
                  <div className="mt-2 flex items-end justify-between gap-3">
                    <p className="text-[11px] leading-relaxed text-muted-foreground tabular-nums">
                      {l.quantity} × {money(l.unitPrice)}
                      <br />
                      {l.itbisRate ? `ITBIS ${l.itbisRate}%` : "Exento"}
                      {l.discount ? ` · Desc. ${money(l.discount)}` : ""}
                    </p>
                    <p className="shrink-0 font-semibold tabular-nums whitespace-nowrap">{money(t.perLine[i].amount)}</p>
                  </div>
                </li>
              ))}
            </ul>
            <DataTable frameClassName="hidden sm:block">
              <thead className="text-left text-[11px] text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="py-2 font-normal">Descripción</th>
                  <th className="py-2 text-right font-normal">Cant.</th>
                  <th className="py-2 text-right font-normal">Precio</th>
                  <th className="py-2 text-right font-normal">ITBIS</th>
                  <th className="py-2 text-right font-normal">Importe</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l, i) => (
                  <tr key={l.id} className="border-b border-border last:border-0">
                    <td className="py-2">{l.description}</td>
                    <td className="py-2 pl-2 text-right tabular-nums">{l.quantity}</td>
                    <td className="py-2 pl-2 text-right tabular-nums whitespace-nowrap">{money(l.unitPrice)}</td>
                    <td className="py-2 pl-2 text-right whitespace-nowrap">{l.itbisRate ? `${l.itbisRate}%` : "Exento"}</td>
                    <td className="py-2 pl-2 text-right tabular-nums whitespace-nowrap">{money(t.perLine[i].amount)}</td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
            {(inv.notes || inv.terms) && (
              <div className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
                {inv.notes && <p className="whitespace-pre-wrap">{inv.notes}</p>}
                {inv.terms && <p className="whitespace-pre-wrap">{inv.terms}</p>}
              </div>
            )}
          </CardContent>
        </Card>
        <div className="grid min-w-0 content-start gap-4">
          <Card>
            <CardContent className="grid gap-1.5 pt-5 text-[13px]">
              <Line label="Subtotal" value={money(t.subtotal)} />
              {t.discountTotal > 0 && <Line label="Descuentos" value={`-${money(t.discountTotal)}`} />}
              {t.itbisTotal > 0 && <Line label="ITBIS" value={money(t.itbisTotal)} />}
              <Line label="Total" value={money(t.total)} strong />
              {t.itbisWithheld > 0 && <Line label="ITBIS retenido" value={`-${money(t.itbisWithheld)}`} />}
              {t.isrWithheld > 0 && <Line label="ISR retenido" value={`-${money(t.isrWithheld)}`} />}
              {inv.kind === "invoice" && inv.status !== "draft" && (
                <>
                  <Line label="Cobrado" value={money(inv.amountPaid)} />
                  <Line label="Pendiente" value={money(pending)} strong />
                </>
              )}
            </CardContent>
          </Card>
          {payments.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Cobros</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-1 text-[13px]">
                {payments.map((p) => (
                  <div key={p.id} className="flex items-center gap-2">
                    <span className="whitespace-nowrap">{formatDate(p.paidOn)}</span>
                    <span className="min-w-0 truncate text-xs text-muted-foreground">{p.method}</span>
                    <span className="ml-auto tabular-nums whitespace-nowrap">{money(p.amount)}</span>
                    <DeleteForm title="Eliminar pago" action={deletePayment}>
                      <input type="hidden" name="id" value={p.id} />
                      <Button variant="ghost" size="sm" className="hover:text-destructive" aria-label="Borrar cobro">
                        <Trash2 className="size-3.5" />
                      </Button>
                    </DeleteForm>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
          {inv.encf && (
            <Card>
              <CardHeader>
                <CardTitle>e-CF</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-1 text-xs text-muted-foreground wrap-anywhere">
                <p>e-NCF: <span className="font-mono text-foreground">{inv.encf}</span></p>
                {inv.trackId && <p>TrackId: <span className="font-mono">{inv.trackId}</span></p>}
                {inv.securityCode && <p>Código de seguridad: <span className="font-mono">{inv.securityCode}</span></p>}
                {inv.signedAt && <p>Firmado: {inv.signedAt}</p>}
                {inv.qrUrl && (
                  <a href={inv.qrUrl} target="_blank" rel="noreferrer" className="text-foreground underline">
                    Consultar timbre en la DGII
                  </a>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="text-[13px]">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}
function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${strong ? "border-t border-border pt-1.5 font-semibold" : "text-muted-foreground"}`}>
      <span className="min-w-0">{label}</span>
      <span className="shrink-0 tabular-nums whitespace-nowrap text-foreground">{value}</span>
    </div>
  );
}
