import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { ServerForm } from "@/components/infra/forms";

export default async function EditServerPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const [s] = await db().select().from(schema.servers).where(eq(schema.servers.id, (await params).id)).limit(1);
  if (!s) notFound();
  return (
    <>
      <PageHeader title={`Editar ${s.name}`} />
      <Card>
        <CardContent className="pt-5">
          <ServerForm server={s} />
        </CardContent>
      </Card>
    </>
  );
}
