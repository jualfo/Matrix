import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { Forbidden } from "@/components/forbidden";
import { PageHeader } from "@/components/ui/page-header";
import { LegalWizard } from "@/components/legal/wizard";
import { wizardData } from "@/lib/legal/wizard-data";
import { legalNumber } from "@/lib/legal/pdf";

export default async function EditLegalDocument({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireUser();
  if (!can(user.role, "legal.manage")) return <Forbidden what="editar documentos legales" />;
  const { id } = await params;
  const [doc] = await db().select().from(schema.legalDocuments).where(eq(schema.legalDocuments.id, id)).limit(1);
  if (!doc) notFound();
  if (doc.status !== "draft") redirect(`/legal/${id}`);
  const data = await wizardData(doc.templateId);
  return (
    <div>
      <PageHeader title={`Editar ${legalNumber(doc.number)}`} description={doc.title} />
      <LegalWizard {...data} initial={{ id: doc.id, templateId: doc.templateId ?? undefined, clientId: doc.clientId, projectId: doc.projectId, title: doc.title, data: doc.data }} />
    </div>
  );
}
