import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { ShieldCheck } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { Forbidden } from "@/components/forbidden";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable } from "@/components/ui/table";
import { PdfPreview } from "@/components/mail/pdf-preview";
import { LegalActions } from "@/components/legal/actions-panel";
import { EVENT_TEXT, STATUS_LABEL, STATUS_TONE, eventsOf } from "@/lib/legal/documents";
import { legalNumber } from "@/lib/legal/pdf";

const when = (d: Date | null) => (d ? new Intl.DateTimeFormat("es-DO", { dateStyle: "medium", timeStyle: "medium", timeZone: "America/Santo_Domingo" }).format(d) : "—");

export default async function LegalDocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireUser();
  if (!can(user.role, "legal.view")) return <Forbidden what="los documentos legales" />;
  const { id } = await params;
  const d = db();
  const [doc] = await d.select().from(schema.legalDocuments).where(eq(schema.legalDocuments.id, id)).limit(1);
  if (!doc) notFound();
  const [[client], [project], [template], events, [accepted]] = await Promise.all([
    doc.clientId ? d.select().from(schema.clients).where(eq(schema.clients.id, doc.clientId)).limit(1) : Promise.resolve([undefined]),
    doc.projectId ? d.select().from(schema.projects).where(eq(schema.projects.id, doc.projectId)).limit(1) : Promise.resolve([undefined]),
    doc.templateId ? d.select({ name: schema.legalTemplates.name }).from(schema.legalTemplates).where(eq(schema.legalTemplates.id, doc.templateId)).limit(1) : Promise.resolve([undefined]),
    eventsOf(doc.id),
    d.select().from(schema.legalSignatures).where(and(eq(schema.legalSignatures.documentId, doc.id), isNotNull(schema.legalSignatures.signedAt))).orderBy(desc(schema.legalSignatures.signedAt)).limit(1),
  ]);

  const facts: [string, React.ReactNode][] = [
    ["Plantilla", template?.name ?? "—"],
    ["Cliente", client ? <Link href={`/facturacion/clientes/${client.id}`} className="hover:underline">{client.name}</Link> : "—"],
    ["Proyecto", project ? <Link href={`/proyectos/${project.slug}/legal`} className="hover:underline">{project.name}</Link> : "—"],
    ["Enviado", doc.sentAt ? `${when(doc.sentAt)} a ${doc.signerEmail}` : "—"],
    ["Vence el enlace", doc.status === "sent" ? when(doc.expiresAt) : "—"],
    ["Huella SHA-256 enviada", doc.pdfHash ? <code className="break-all text-xs">{doc.pdfHash}</code> : "—"],
  ];

  return (
    <div className="grid gap-[var(--space-5)]">
      <PageHeader
        title={doc.title}
        description={`${legalNumber(doc.number)} · creado el ${when(doc.createdAt)}`}
        actions={<Badge tone={STATUS_TONE[doc.status]}>{STATUS_LABEL[doc.status]}</Badge>}
      />
      <div className="grid gap-[var(--space-5)] lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-[var(--space-4)]">
          <PdfPreview href={`/api/legal/${doc.id}/pdf`} />
        </div>
        <div className="grid content-start gap-[var(--space-4)]">
          <LegalActions
            id={doc.id}
            status={doc.status}
            signerName={doc.signerName ?? client?.contactName ?? client?.name ?? ""}
            signerEmail={doc.signerEmail ?? client?.email ?? ""}
            signerPhone={doc.signerPhone ?? client?.phone ?? ""}
            blanks={doc.body.includes("__________")}
          />

          {accepted && (
            <Card>
              <CardContent className="grid gap-2 p-[var(--space-4)]">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <ShieldCheck className="size-4 text-[var(--success,#15803d)]" /> Evidencia de la aceptación
                </h2>
                <dl className="grid grid-cols-[9rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
                  <dt className="text-muted-foreground">Aceptado por</dt>
                  <dd>{accepted.signedName}</dd>
                  <dt className="text-muted-foreground">Correo verificado</dt>
                  <dd>{accepted.email}</dd>
                  <dt className="text-muted-foreground">Fecha y hora</dt>
                  <dd>{when(accepted.signedAt)}</dd>
                  <dt className="text-muted-foreground">IP</dt>
                  <dd>{accepted.ip ?? "—"}</dd>
                  <dt className="text-muted-foreground">Dispositivo</dt>
                  <dd className="break-words text-xs">{accepted.userAgent ?? "—"}</dd>
                  <dt className="text-muted-foreground">Texto aceptado</dt>
                  <dd className="text-xs">{accepted.acceptedText}</dd>
                  <dt className="text-muted-foreground">Tu firma digital</dt>
                  <dd>{doc.sealed ? "Sí, con tu certificado" : "No (sin certificado disponible)"}</dd>
                  <dt className="text-muted-foreground">Huella del PDF final</dt>
                  <dd>
                    <code className="break-all text-xs">{doc.signedPdfHash}</code>
                  </dd>
                </dl>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="grid gap-2 p-[var(--space-4)]">
              <h2 className="text-sm font-semibold">Datos</h2>
              <dl className="grid grid-cols-[9rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
                {facts.map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="min-w-0">{v}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          <section className="grid gap-2">
            <h2 className="text-sm font-semibold">Bitácora</h2>
            <DataTable>
              <thead>
                <tr>
                  <th>Cuándo</th>
                  <th>Qué pasó</th>
                  <th>IP</th>
                </tr>
              </thead>
              <tbody>
                {events.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap">{when(e.at)}</td>
                    <td>
                      {EVENT_TEXT[e.kind] ?? e.kind}
                      {e.detail && <span className="block text-xs text-muted-foreground">{e.detail}</span>}
                    </td>
                    <td>{e.ip ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </section>
        </div>
      </div>
    </div>
  );
}
