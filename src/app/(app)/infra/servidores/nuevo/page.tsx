import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { ServerForm } from "@/components/infra/forms";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Nuevo servidor" };

export default async function NewServerPage() {
  if (!(await requirePermission("infra.view"))) return <Forbidden what="Infraestructura" />;
  await requireUser();
  return (
    <>
      <PageHeader title="Nuevo servidor" description="La credencial se guarda cifrada en el Vault y solo se usa desde el servicio de terminal." />
      <Card>
        <CardContent className="pt-5">
          <ServerForm />
        </CardContent>
      </Card>
    </>
  );
}
