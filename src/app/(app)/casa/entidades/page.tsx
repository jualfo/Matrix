import { PageHeader } from "@/components/ui/page-header";
import { EntityTable } from "@/components/casa/entities";
import { NeedHa } from "@/components/casa/need-ha";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Entidades · Casa" };

export default async function EntitiesPage() {
  if (!(await requirePermission("infra.manage"))) return <Forbidden what="Casa" />;
  return (
    <>
      <PageHeader title="Entidades" description="Todo lo que Home Assistant conoce, con su estado en vivo. Toca una para controlarla, ver su historial o sus atributos." />
      <NeedHa>
        <EntityTable />
      </NeedHa>
    </>
  );
}
