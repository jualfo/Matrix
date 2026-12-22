import { requireUser } from "@/lib/auth";
import { infraLookups } from "@/lib/infra/queries";
import { godaddyStatus } from "@/lib/dns/godaddy";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { AddDomain } from "@/components/infra/add-domain";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Añadir dominio" };

export default async function NewDomainPage({ searchParams }: { searchParams: Promise<{ proyecto?: string }> }) {
  if (!(await requirePermission("infra.view"))) return <Forbidden what="Infraestructura" />;
  await requireUser();
  const [lookups, gd] = await Promise.all([infraLookups(), godaddyStatus()]);
  return (
    <>
      <PageHeader title="Añadir dominio" />
      <Card>
        <CardContent className="pt-5">
          <AddDomain lookups={lookups} projectId={(await searchParams).proyecto} godaddy={gd.connected} />
        </CardContent>
      </Card>
    </>
  );
}
