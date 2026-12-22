import { CheckCircle2, CircleAlert, Clock3, ShieldCheck, XCircle } from "lucide-react";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { getBillingSettings } from "@/lib/billing/settings";
import { formatTaxId } from "@/lib/billing/tax-id";
import { legalNumber } from "@/lib/legal/pdf";
import { HashCheck } from "@/components/legal/hash-check";

export const dynamic = "force-dynamic";
export const metadata = { title: "Verificar contrato", robots: { index: false, follow: false } };

const when = (d: Date | null) => (d ? new Intl.DateTimeFormat("es-DO", { dateStyle: "long", timeStyle: "short", timeZone: "America/Santo_Domingo" }).format(d) + " (hora de Santo Domingo)" : "—");
/** j***z@gmail.com: se ve lo justo para reconocerlo. */
const mask = (e: string | null) => (e ? e.replace(/^(.)(.*)(.)@/, (_, a: string, mid: string, z: string) => `${a}${"•".repeat(Math.min(6, Math.max(2, mid.length)))}${z}@`) : "—");

/** Verificación pública de un contrato (a la que lleva el QR de la constancia). */
export default async function VerifyContract({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = db();
  const [doc] = /^[a-z0-9]{20,32}$/i.test(id) ? await d.select().from(schema.legalDocuments).where(eq(schema.legalDocuments.id, id)).limit(1) : [];
  const s = await getBillingSettings();
  const provider = s.razonSocial || s.nombreComercial || "Matrix";
  const shell = (children: React.ReactNode) => (
    <main className="min-h-dvh bg-zinc-100 px-4 py-8 text-zinc-900">
      <div className="mx-auto grid max-w-2xl gap-4">
        <p className="text-center text-sm font-semibold tracking-wide text-[#0f2e2f]">{provider} · Verificación de contratos</p>
        {children}
      </div>
    </main>
  );
  if (!doc || doc.status === "draft")
    return shell(
      <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
        <CircleAlert className="mx-auto size-10 text-amber-500" />
        <h1 className="mt-3 text-lg font-semibold">No encontramos este contrato</h1>
        <p className="mt-1 text-sm text-zinc-600">Revisa que el enlace o el código QR estén completos.</p>
      </div>,
    );
  const [sig] = await d.select().from(schema.legalSignatures).where(and(eq(schema.legalSignatures.documentId, doc.id), isNotNull(schema.legalSignatures.signedAt))).orderBy(desc(schema.legalSignatures.signedAt)).limit(1);
  const state =
    doc.status === "signed"
      ? { icon: CheckCircle2, tone: "bg-emerald-50 text-emerald-900 ring-emerald-200", title: "Contrato aceptado y vigente", text: "El cliente lo aceptó electrónicamente y no ha sido anulado." }
      : doc.status === "void"
        ? { icon: XCircle, tone: "bg-red-50 text-red-900 ring-red-200", title: "Contrato anulado", text: `Fue anulado el ${when(doc.voidedAt)}. Ya no tiene efecto.` }
        : { icon: Clock3, tone: "bg-amber-50 text-amber-900 ring-amber-200", title: "Esperando aceptación", text: "Se envió al cliente pero todavía no lo ha aceptado." };
  const rows: [string, React.ReactNode][] = [
    ["Documento", `${legalNumber(doc.number)} · ${doc.title}`],
    ["Proveedor", `${provider}${s.rnc ? ` · ${formatTaxId(s.rnc)}` : ""}`],
    ["Aceptado por", sig?.signedName ?? doc.signerName ?? "—"],
    ["Correo verificado", mask(sig?.email ?? doc.signerEmail)],
    ["Fecha de aceptación", when(doc.signedAt)],
    ["Firma digital del proveedor", doc.sealed ? "Sí, con su certificado digital" : "No"],
    ["Huella del contrato enviado", <code key="o" className="break-all text-xs">{doc.pdfHash ?? "—"}</code>],
    ["Huella de la copia final", <code key="f" className="break-all text-xs">{doc.signedPdfHash ?? "—"}</code>],
  ];
  const Icon = state.icon;
  return shell(
    <>
      <div className={`flex gap-4 rounded-2xl p-6 ring-1 ${state.tone}`}>
        <Icon className="size-8 shrink-0" />
        <div>
          <h1 className="text-lg font-semibold">{state.title}</h1>
          <p className="text-sm opacity-90">{state.text}</p>
        </div>
      </div>
      <div className="rounded-2xl bg-white p-6 shadow-sm">
        <dl className="grid gap-x-4 gap-y-3 text-sm sm:grid-cols-[12rem_minmax(0,1fr)]">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-zinc-500">{k}</dt>
              <dd className="min-w-0 font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      {doc.status !== "void" && (doc.pdfHash || doc.signedPdfHash) && (
        <div className="grid gap-3 rounded-2xl bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="size-5 text-[#0f766e]" /> Comprueba tu copia
          </h2>
          <HashCheck original={doc.pdfHash} final={doc.signedPdfHash} />
        </div>
      )}
      <p className="text-center text-xs text-zinc-500">Aceptación electrónica conforme a la Ley 126-02 y el Decreto 335-03 de la República Dominicana.</p>
    </>,
  );
}
