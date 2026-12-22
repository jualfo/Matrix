"use client";
import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { InvoiceStudio, type InvoiceClient, type StudioInvoice } from "@/components/arc/blocks/invoice-studio/invoice-studio";
import { addPayment, copyInvoice, deleteDraftById, emailInvoice, saveInvoice } from "@/lib/actions/billing";

type Line = { id: string; description: string; kind: "service" | "good"; quantity: number; unitPrice: number; discount: number; itbisRate: number };
export type StudioRow = {
  id: string;
  number: string;
  clientId: string;
  status: "draft" | "issued" | "paid" | "void";
  issueDate: string;
  dueDate: string | null;
  currency: "DOP" | "USD";
  exchangeRate: number;
  ecfType: string | null;
  notes: string | null;
  terms: string | null;
  paymentInfo: string | null;
  reminders: boolean;
  subtotal: number;
  itbisTotal: number;
  withheld: number;
  total: number;
  amountPaid: number;
  sentAt: string | null;
  projectId: string | null;
  lines: Line[];
  payments: { id: string; amount: number; paidOn: string; method: string }[];
};
type Client = { id: string; name: string; contact: string; email: string; address: string; rnc: string | null };

const TONES = ["teal", "sky", "orchid", "violet", "rose", "amber", "green"] as const;
const days = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
const fmtWhen = (iso: string) => new Date(iso).toLocaleString("es-DO", { timeZone: "America/Santo_Domingo", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Une el Invoice Studio de Arc con las facturas reales (e-CF incluidas): borradores editables, envío y cobros. */
export function StudioView({ rows, clients, studio, viewer }: { rows: StudioRow[]; clients: Client[]; studio: { name: string; email: string; address: [string, string]; bank: string }; viewer: { name: string; email: string; avatar?: string } }) {
  const router = useRouter();
  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);

  // Nombre corto para la interfaz: las siglas entre paréntesis si las hay (CEDIMAT), si no el nombre.
  const short = (n: string) => /\(([^)]{2,30})\)\s*$/.exec(n)?.[1] ?? n;
  const studioClients: InvoiceClient[] = clients.map((c, i) => ({
    id: c.id,
    name: short(c.name),
    contact: c.contact,
    email: c.email,
    avatar: "",
    address: [c.address || (c.rnc ? `RNC ${c.rnc}` : "—"), c.address && c.rnc ? `RNC ${c.rnc}` : ""],
    tone: TONES[i % TONES.length],
  }));

  const invoices: StudioInvoice[] = rows.map((r) => {
    // El estudio aplica una sola tasa: la de las líneas (18 % o exento), o la efectiva si se mezclan.
    const rates = [...new Set(r.lines.map((l) => l.itbisRate))];
    const taxRate = rates.length === 1 ? rates[0] : r.subtotal ? Math.round((r.itbisTotal / r.subtotal) * 1000) / 10 : 0;
    const activity = [
      ...r.payments.map((p) => ({ id: `p-${p.id}`, text: `Cobro de ${new Intl.NumberFormat("es-DO", { style: "currency", currency: r.currency }).format(p.amount)} (${p.method})`, when: p.paidOn.split("-").reverse().join("/") })),
      ...(r.sentAt ? [{ id: `s-${r.id}`, text: "Enviada por correo", when: fmtWhen(r.sentAt) }] : []),
      ...(r.status !== "draft" ? [{ id: `i-${r.id}`, text: r.ecfType ? `Emitida como e-CF ${r.number}` : "Emitida", when: r.issueDate.split("-").reverse().join("/") }] : [{ id: `d-${r.id}`, text: "Borrador", when: r.issueDate.split("-").reverse().join("/") }]),
      ...(r.withheld ? [{ id: `w-${r.id}`, text: `Retenciones del cliente: ${new Intl.NumberFormat("es-DO", { style: "currency", currency: r.currency }).format(r.withheld)}` , when: "" }] : []),
    ];
    return {
      id: r.id,
      number: r.number,
      clientId: r.clientId,
      status: r.status === "draft" ? "draft" : r.status === "paid" ? "paid" : "sent",
      issued: r.issueDate,
      terms: r.dueDate ? Math.max(0, days(r.issueDate, r.dueDate)) : 0,
      taxRate,
      items: r.lines.map((l) => ({ id: l.id, description: l.description, quantity: l.quantity, rate: l.unitPrice })),
      notes: r.notes ?? "",
      methods: { card: false, applePay: false, googlePay: false, bank: true },
      reminders: r.reminders,
      activity,
      paidOn: r.status === "paid" ? (r.payments[0]?.paidOn ?? r.issueDate) : undefined,
      paidWith: r.status === "paid" ? (r.payments[0]?.method.toLowerCase().includes("cheque") ? "check" : r.payments[0]?.method.toLowerCase().includes("tarjeta") ? "card" : "bank") : undefined,
    };
  });
  const currency = rows.length && rows.every((r) => r.currency === "USD") ? "USD" : "DOP";

  if (!invoices.length)
    return (
      <div className="grid place-items-center gap-3 rounded-2xl border border-dashed border-border p-12 text-center">
        <p className="text-sm text-muted-foreground">Aún no hay facturas. Crea la primera para verla aquí.</p>
        <button type="button" onClick={() => router.push("/facturacion/nueva")} className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground">
          Nueva factura
        </button>
      </div>
    );

  return (
    <div className="-mx-4 -my-5 h-[calc(100dvh-3rem)] md:-mx-6 md:-my-6">
    <InvoiceStudio
      invoices={invoices}
      clients={studioClients}
      studio={studio}
      viewer={viewer}
      currency={currency}
      defaultInvoiceId={invoices[0].id}
      onNew={(base) => {
        if (!base) return router.push("/facturacion/nueva");
        const fd = new FormData();
        fd.set("id", base.id);
        fd.set("as", "invoice");
        void copyInvoice(fd);
      }}
      onSave={async (lines, inv) => {
        const r = byId.get(inv.id);
        if (!r || r.status !== "draft") return;
        const rate = [0, 16, 18].includes(inv.taxRate) ? inv.taxRate : 18;
        const due = new Date(Date.parse(`${inv.issued}T12:00:00Z`) + inv.terms * 86_400_000).toISOString().slice(0, 10);
        const res = await saveInvoice({
          id: r.id,
          kind: "invoice",
          clientId: inv.clientId,
          projectId: r.projectId,
          issueDate: inv.issued,
          dueDate: inv.terms ? due : null,
          currency: r.currency,
          exchangeRate: r.exchangeRate,
          ecfType: (r.ecfType as never) ?? null,
          notes: inv.notes,
          terms: r.terms,
          paymentInfo: r.paymentInfo,
          reminders: inv.reminders,
          lines: lines.map((l, i) => ({ description: l.description, kind: r.lines[i]?.kind ?? "service", quantity: l.quantity, unitPrice: l.rate, discount: 0, itbisRate: rate })),
        });
        if (res.error) throw new Error(res.error);
      }}
      onSend={async (inv, details) => {
        const fd = new FormData();
        fd.set("id", inv.id);
        fd.set("to", details.to);
        if (details.copyMe) fd.set("cc", viewer.email);
        fd.set("subject", `Factura ${inv.number} · ${studio.name}`);
        fd.set("body", details.message);
        const r = await emailInvoice(undefined, fd);
        if (r?.error) throw new Error(r.error);
        router.refresh();
      }}
      onRecordPayment={async (inv) => {
        const r = byId.get(inv.id);
        if (!r) return;
        const due = Math.round((r.total - r.withheld - r.amountPaid) * 100) / 100;
        const fd = new FormData();
        fd.set("invoiceId", r.id);
        fd.set("amount", String(due > 0 ? due : r.total));
        fd.set("paidOn", new Date(Date.now() - 4 * 3_600_000).toISOString().slice(0, 10));
        fd.set("method", inv.paidWith === "card" ? "tarjeta" : inv.paidWith === "check" ? "cheque" : "transferencia");
        const res = await addPayment(undefined, fd);
        if (res?.error) console.error(res.error);
        router.refresh();
      }}
      onDeleteDraft={async (inv) => {
        const r = await deleteDraftById(inv.id);
        if (!r.ok) throw new Error(r.error);
        router.refresh();
      }}
      onRemind={async (inv) => {
        const c = studioClients.find((x) => x.id === inv.clientId);
        if (!c?.email) throw new Error("El cliente no tiene correo.");
        const fd = new FormData();
        fd.set("id", inv.id);
        fd.set("to", c.email);
        fd.set("subject", `Recordatorio: factura ${inv.number}`);
        fd.set("body", `Hola ${c.contact},\n\nTe recordamos que la factura ${inv.number} está pendiente de pago. Te la adjuntamos de nuevo.\n\nGracias,\n${viewer.name}`);
        const r = await emailInvoice(undefined, fd);
        if (r?.error) throw new Error(r.error);
      }}
      onSettings={() => router.push("/facturacion/ecf")}
    />
    </div>
  );
}
