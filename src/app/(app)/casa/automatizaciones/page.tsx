import { PageHeader } from "@/components/ui/page-header";
import { NeedHa } from "@/components/casa/need-ha";
import { Automations } from "@/components/casa/automations";

export const metadata = { title: "Automatizaciones · Casa" };

export default function AutomationsPage() {
  return (
    <>
      <PageHeader title="Automatizaciones, scripts y escenas" description="Actívalas, ejecútalas, edítalas o crea nuevas. Los cambios se guardan en Home Assistant y se recargan al momento." />
      <NeedHa>
        <Automations />
      </NeedHa>
    </>
  );
}
