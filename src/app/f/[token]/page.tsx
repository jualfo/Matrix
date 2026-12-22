import { and, desc, eq, gte } from "drizzle-orm";
import { db, schema } from "@/db";
import { requestMeta } from "@/lib/auth/session";
import { sha256Hex } from "@/lib/crypto";
import { getBillingSettings } from "@/lib/billing/settings";
import { acceptanceText, logLegal } from "@/lib/legal/documents";
import { legalNumber } from "@/lib/legal/pdf";
import { ContractPreview } from "@/components/legal/preview";
import { AcceptPanel } from "@/components/legal/accept-panel";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Contrato para aceptar", robots: { index: false, follow: false } };

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="min-h-dvh bg-[var(--surface-muted,#f5f7f8)] p-4 md:p-8">{children}</main>;
}

/** Página pública donde el cliente lee y acepta el contrato. El enlace es único y vence. */
export default async function AcceptPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const d = db();
  const [sig] = /^[\w-]{20,64}$/.test(token) ? await d.select().from(schema.legalSignatures).where(eq(schema.legalSignatures.tokenHash, sha256Hex(token))).limit(1) : [];
  const [doc] = sig ? await d.select().from(schema.legalDocuments).where(eq(schema.legalDocuments.id, sig.documentId)).limit(1) : [];
  const s = await getBillingSettings();
  const who = s.nombreComercial || s.razonSocial || "Matrix";
  const closed = !sig || !doc ? "Este enlace no es válido." : doc.status === "void" || sig.revokedAt ? "Este enlace ya no es válido. Pide uno nuevo a quien te lo envió." : !sig.signedAt && sig.expiresAt.getTime() < Date.now() ? "Este enlace venció. Pide uno nuevo a quien te lo envió." : null;
  if (closed || !sig || !doc)
    return (
      <Shell>
        <div className="mx-auto max-w-md rounded-[var(--radius-panel)] border border-border bg-[var(--surface,#fff)] p-6 text-center">
          <p className="font-medium">{closed}</p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{who}</p>
        </div>
      </Shell>
    );

  // Bitácora: una apertura por IP cada 10 minutos.
  const meta = await requestMeta();
  const [recent] = await d
    .select({ id: schema.legalEvents.id })
    .from(schema.legalEvents)
    .where(and(eq(schema.legalEvents.documentId, doc.id), eq(schema.legalEvents.kind, "viewed"), gte(schema.legalEvents.at, new Date(Date.now() - 600_000))))
    .orderBy(desc(schema.legalEvents.at))
    .limit(1);
  if (!recent && !sig.signedAt) await logLegal(doc.id, "viewed", undefined, meta);

  return (
    <Shell>
      <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid content-start gap-3">
          <div>
            <p className="text-sm text-[var(--text-secondary)]">{who} · {legalNumber(doc.number)}</p>
            <h1 className="text-xl font-semibold">{doc.title}</h1>
          </div>
          <ContractPreview body={doc.body} className="max-h-none" />
          <p className="text-xs text-[var(--text-secondary)]">Huella SHA-256 del contrato: <code className="break-all">{doc.pdfHash}</code></p>
        </div>
        <aside className="grid content-start gap-4 lg:sticky lg:top-8 lg:self-start">
          <div className="rounded-[var(--radius-panel)] border border-border bg-[var(--surface,#fff)] p-5">
            {sig.signedAt ? (
              <div className="grid gap-2 text-center">
                <p className="font-semibold">Este contrato ya fue aceptado</p>
                <p className="text-sm text-[var(--text-secondary)]">por {sig.signedName}</p>
              </div>
            ) : (
              <AcceptPanel token={token} email={sig.email} signerName={doc.signerName ?? ""} acceptance={acceptanceText(doc.title, doc.number, doc.pdfHash ?? "")} />
            )}
          </div>
          <Button asChild variant="outline">
            <a href={`/f/${token}/pdf`}>{sig.signedAt ? "Descargar el contrato aceptado" : "Descargar el contrato en PDF"}</a>
          </Button>
        </aside>
      </div>
    </Shell>
  );
}
