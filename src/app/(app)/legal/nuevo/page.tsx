import { requireUser } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { Forbidden } from "@/components/forbidden";
import { PageHeader } from "@/components/ui/page-header";
import { LegalWizard } from "@/components/legal/wizard";
import { wizardData } from "@/lib/legal/wizard-data";

export const metadata = { title: "Nuevo documento · Legal" };

export default async function NewLegalDocument({ searchParams }: { searchParams: Promise<{ plantilla?: string; proyecto?: string; cliente?: string }> }) {
  const { user } = await requireUser();
  if (!can(user.role, "legal.manage")) return <Forbidden what="crear documentos legales" />;
  const sp = await searchParams;
  const data = await wizardData();
  const project = data.projects.find((p) => p.id === sp.proyecto);
  return (
    <div>
      <PageHeader title="Nuevo documento" description="Elige una plantilla, el cliente y el proyecto, y responde el cuestionario. A la derecha ves el contrato mientras lo llenas." />
      <LegalWizard
        {...data}
        initial={{
          templateId: data.templates.some((t) => t.id === sp.plantilla) ? sp.plantilla : undefined,
          clientId: sp.cliente ?? project?.clientId ?? null,
          projectId: project?.id ?? null,
        }}
      />
    </div>
  );
}
