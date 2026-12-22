import { haStatus } from "@/lib/ha/client";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { HaConnectForm } from "@/components/casa/forms";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Conexión con Home Assistant" };

export default async function HaConnPage() {
  if (!(await requirePermission("infra.manage"))) return <Forbidden what="Casa" />;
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
