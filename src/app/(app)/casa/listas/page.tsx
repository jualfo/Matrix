import { PageHeader } from "@/components/ui/page-header";
import { NeedHa } from "@/components/casa/need-ha";
import { TodoLists } from "@/components/casa/todo";

export const metadata = { title: "Listas · Casa" };

export default function ListsPage() {
  return (
    <>
      <PageHeader title="Listas" description="Las listas de Home Assistant (compras, tareas de la casa…), sincronizadas al momento." />
      <NeedHa>
        <TodoLists />
      </NeedHa>
    </>
  );
}
