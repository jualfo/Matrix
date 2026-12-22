import { PageHeader } from "@/components/ui/page-header";
import { NeedHa } from "@/components/casa/need-ha";
import { Automations } from "@/components/casa/automations";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Automatizaciones · Casa" };

export default async function AutomationsPage() {
  if (!(await requirePermission("infra.manage"))) return <Forbidden what="Casa" />;
  return (
    <>
      <PageHeader title="Automatizaciones, scripts y escenas" description="Actívalas, ejecútalas, edítalas o crea nuevas. Los cambios se guardan en Home Assistant y se recargan al momento." />
      <NeedHa>
        <Automations />
      </NeedHa>
    </>
  );
}
