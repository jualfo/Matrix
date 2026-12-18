import { requireUser } from "@/lib/auth";
import { infraLookups } from "@/lib/infra/queries";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { DomainForm } from "@/components/infra/forms";

export const metadata = { title: "Nuevo dominio" };

export default async function NewDomainPage({ searchParams }: { searchParams: Promise<{ proyecto?: string }> }) {
  await requireUser();
  const lookups = await infraLookups();
  return (
    <>
      <PageHeader title="Nuevo dominio" />
      <Card>
        <CardContent className="pt-5">
          <DomainForm lookups={lookups} projectId={(await searchParams).proyecto} />
        </CardContent>
      </Card>
    </>
  );
}
