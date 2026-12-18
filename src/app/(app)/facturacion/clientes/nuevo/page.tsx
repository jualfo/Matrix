import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { ClientForm } from "@/components/billing/client-form";

export const metadata = { title: "Nuevo cliente" };

export default async function NewClientPage() {
  await requireUser();
  return (
    <>
      <PageHeader title="Nuevo cliente" />
      <Card>
        <CardContent className="pt-5">
          <ClientForm />
        </CardContent>
      </Card>
    </>
  );
}
