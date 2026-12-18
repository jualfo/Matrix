import { haStatus } from "@/lib/ha/client";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { HaConnectForm } from "@/components/casa/forms";

export const metadata = { title: "Conexión con Home Assistant" };

export default async function HaConnPage() {
  const st = await haStatus();
  return (
    <>
      <PageHeader title="Conexión con Home Assistant" />
      <Card>
        <CardContent className="pt-5">
          <HaConnectForm connected={st.connected} url={st.url} />
        </CardContent>
      </Card>
    </>
  );
}
