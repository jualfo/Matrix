import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { Forbidden } from "@/components/forbidden";
import { PageHeader } from "@/components/ui/page-header";
import { TemplateEditor } from "@/components/legal/template-editor";

export default async function LegalTemplatePage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireUser();
  if (!can(user.role, "legal.manage")) return <Forbidden what="las plantillas legales" />;
  const { id } = await params;
  if (id === "nueva") return (
    <div>
      <PageHeader title="Nueva plantilla" description="Escribe el contrato con {{campos}} y define el cuestionario que los llena." />
      <TemplateEditor />
    </div>
  );
  const [t] = await db().select().from(schema.legalTemplates).where(eq(schema.legalTemplates.id, id)).limit(1);
  if (!t) notFound();
  return (
    <div>
      <PageHeader title={t.name} description={t.demo ? "Plantilla DEMO: revísala con un abogado antes de usarla con clientes. Mejor duplícala y ajusta la copia." : (t.description ?? undefined)} />
      <TemplateEditor initial={{ id: t.id, name: t.name, description: t.description, body: t.body, fields: t.fields, active: t.active }} />
    </div>
  );
}
