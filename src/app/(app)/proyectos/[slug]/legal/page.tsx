import Link from "next/link";
import { FileSignature, Plus } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { getProjectBySlug } from "@/lib/queries";
import { Forbidden } from "@/components/forbidden";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty";
import { LegalDocumentsTable } from "@/components/legal/documents-table";
import { documentsFor } from "@/lib/legal/documents";

/** Contratos y documentos legales del proyecto. */
export default async function ProjectLegal({ params }: { params: Promise<{ slug: string }> }) {
  const { user } = await requireUser();
  if (!can(user.role, "legal.view")) return <Forbidden what="los documentos legales" />;
  const p = await getProjectBySlug((await params).slug);
  const rows = await documentsFor({ projectId: p.id });
  const q = new URLSearchParams({ proyecto: p.id, ...(p.clientId ? { cliente: p.clientId } : {}) });
  return (
    <div className="grid gap-[var(--space-4)]">
      <div className="flex gap-2">
        <Button asChild>
          <Link href={`/legal/nuevo?${q}`}>
            <Plus className="size-4" /> Nuevo contrato
          </Link>
        </Button>
        <Button asChild variant="ghost">
          <Link href="/legal">Ver todo en Legal</Link>
        </Button>
      </div>
      {rows.length ? <LegalDocumentsTable rows={rows} showProject={false} /> : <EmptyState icon={FileSignature} title="Este proyecto no tiene contratos" description="Crea uno desde una plantilla: se llena con los datos del cliente y del proyecto." />}
    </div>
  );
}
