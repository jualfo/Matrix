import { desc } from "drizzle-orm";
import { CheckCircle2, Circle } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { getBillingSettings, emitterReady } from "@/lib/billing/settings";
import { ECF_LABELS } from "@/lib/billing/ecf-xml";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty";
import { CertificateForm, ProfileForm, SequenceForm, TestDgii } from "@/components/billing/ecf-settings";
import { formatDate } from "@/lib/utils";
import { Receipt } from "lucide-react";
import { DataTable } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "e-CF y DGII" };

export default async function EcfSettingsPage() {
  if (!(await requirePermission("billing.view"))) return <Forbidden what="Facturación" />;
  const { user } = await requireUser();
  if (!can(user.role, "billing.ecf")) return <EmptyState icon={Receipt} title="Solo el Owner configura la facturación electrónica" />;
  const [s, seqs] = await Promise.all([getBillingSettings(), db().select().from(schema.ecfSequences).orderBy(desc(schema.ecfSequences.createdAt))]);
  const steps = [
    { done: emitterReady(s), text: "Datos del emisor (RNC, razón social, dirección)" },
    { done: !!s.certificate, text: "Certificado digital para procedimiento tributario (DigiFirma / Cámara de Comercio u otra entidad autorizada)" },
    { done: seqs.some((q) => q.active), text: "Secuencias e-NCF autorizadas en la Oficina Virtual de la DGII" },
    { done: s.ecfEnvironment !== "TesteCF", text: "Pasar el proceso de certificación de la DGII (CerteCF) y cambiar a Producción" },
  ];
  const { certificate: _c, certificatePassword: _p, certificateInfo, reminderDays: _r, logoSvg, ...profile } = s;
  void _c;
  void _p;
  void _r;
  return (
    <>
      <PageHeader title="Facturación electrónica (e-CF)" description="Matrix firma con tu certificado y envía los comprobantes directamente a la DGII." />
      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Pasos</CardTitle>
            <Badge tone={s.ecfEnvironment === "eCF" ? "success" : "warning"}>
              {s.ecfEnvironment === "eCF" ? "Producción" : s.ecfEnvironment === "CerteCF" ? "Certificación" : "Pruebas"}
            </Badge>
          </CardHeader>
          <CardContent className="grid gap-2">
            {steps.map((st) => (
              <p key={st.text} className="flex items-start gap-2 text-[13px]">
                {st.done ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> : <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
                {st.text}
              </p>
            ))}
            <p className="pt-1 text-xs text-muted-foreground">
              En el ambiente de pruebas los comprobantes no tienen validez fiscal. La DGII exige completar su set de pruebas antes de autorizarte en producción.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Emisor</CardTitle>
              <CardDescription>Aparece en cada e-CF y en el PDF.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ProfileForm p={{ ...profile, hasLogo: !!logoSvg }} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Certificado digital</CardTitle>
              <CardDescription>Se guarda cifrado. Solo se usa en el servidor para firmar y autenticarse con la DGII.</CardDescription>
            </div>
            {certificateInfo && <Badge tone={new Date(certificateInfo.validTo) > new Date() ? "success" : "danger"}>Vence {formatDate(new Date(certificateInfo.validTo))}</Badge>}
          </CardHeader>
          <CardContent className="grid gap-4">
            {certificateInfo && <p className="break-all text-xs text-muted-foreground">{certificateInfo.subject}</p>}
            <CertificateForm />
            {s.certificate && <TestDgii />}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Secuencias e-NCF</CardTitle>
              <CardDescription>Copia los rangos autorizados en la Oficina Virtual. Al registrar una nueva del mismo tipo, la anterior se desactiva.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4">
            {seqs.length > 0 && (
              <DataTable>
                <thead className="text-left text-[11px] text-muted-foreground">
                  <tr>
                    <th className="pb-1 font-normal">Tipo</th>
                    <th className="pb-1 font-normal">Siguiente</th>
                    <th className="pb-1 font-normal">Hasta</th>
                    <th className="pb-1 font-normal">Vence</th>
                    <th className="pb-1 font-normal">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {seqs.map((q) => (
                    <tr key={q.id} className="border-t border-border">
                      <td className="py-1.5">E{q.type} · {ECF_LABELS[q.type]}</td>
                      <td className="py-1.5 font-mono text-xs">E{q.type}{String(q.nextNumber).padStart(10, "0")}</td>
                      <td className="py-1.5 tabular-nums">{q.endNumber}</td>
                      <td className="py-1.5">{formatDate(q.expiresAt)}</td>
                      <td className="py-1.5">{q.active ? <Badge tone="success">Activa</Badge> : <Badge>Inactiva</Badge>}</td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            )}
            <SequenceForm />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
