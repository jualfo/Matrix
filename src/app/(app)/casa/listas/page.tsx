import { PageHeader } from "@/components/ui/page-header";
import { NeedHa } from "@/components/casa/need-ha";
import { TodoLists } from "@/components/casa/todo";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Listas · Casa" };

export default async function ListsPage() {
  if (!(await requirePermission("infra.manage"))) return <Forbidden what="Casa" />;
  return (
    <>
      <PageHeader title="Listas" description="Las listas de Home Assistant (compras, tareas de la casa…), sincronizadas al momento." />
      <NeedHa>
        <TodoLists />
      </NeedHa>
    </>
  );
}
