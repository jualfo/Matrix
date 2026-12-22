import { requireUser } from "@/lib/auth";
import { infraLookups } from "@/lib/infra/queries";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { MonitorForm } from "@/components/infra/forms";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Nuevo monitor" };

export default async function NewMonitorPage() {
  if (!(await requirePermission("infra.view"))) return <Forbidden what="Infraestructura" />;
  await requireUser();
  return (
    <>
      <PageHeader title="Nuevo monitor" />
      <Card>
        <CardContent className="pt-5">
          <MonitorForm lookups={await infraLookups()} />
        </CardContent>
      </Card>
    </>
  );
}
