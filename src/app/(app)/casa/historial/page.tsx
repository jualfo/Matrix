import { PageHeader } from "@/components/ui/page-header";
import { NeedHa } from "@/components/casa/need-ha";
import { HistoryExplorer } from "@/components/casa/history";

export const metadata = { title: "Historial · Casa" };

export default function HistoryPage() {
  return (
    <>
      <PageHeader title="Historial y registro" description="Compara cómo cambian tus sensores y dispositivos en el tiempo, y qué pasó en casa (quién o qué encendió cada cosa)." />
      <NeedHa>
        <HistoryExplorer />
      </NeedHa>
    </>
  );
}
