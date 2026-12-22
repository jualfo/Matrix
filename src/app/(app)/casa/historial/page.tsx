import { PageHeader } from "@/components/ui/page-header";
import { NeedHa } from "@/components/casa/need-ha";
import { HistoryExplorer } from "@/components/casa/history";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Historial · Casa" };

export default async function HistoryPage() {
  if (!(await requirePermission("infra.manage"))) return <Forbidden what="Casa" />;
  return (
    <>
      <PageHeader title="Historial y registro" description="Compara cómo cambian tus sensores y dispositivos en el tiempo, y qué pasó en casa (quién o qué encendió cada cosa)." />
      <NeedHa>
        <HistoryExplorer />
      </NeedHa>
    </>
  );
}
