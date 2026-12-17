import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/shell/avatar";
import { ProfileForm } from "@/components/settings/profile-form";

export const metadata = { title: "Ajustes" };

export default async function SettingsPage() {
  const { user } = await requireUser();
  const [tz] = await db()
    .select()
    .from(schema.settings)
    .where(and(eq(schema.settings.scope, "user"), eq(schema.settings.ownerId, user.id), eq(schema.settings.key, "timezone")))
    .limit(1);
  return (
    <>
      <PageHeader title="Perfil" description="Tus datos dentro de Matrix." />
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <Avatar name={user.name} image={user.image} className="size-12" />
            <div>
              <CardTitle>{user.name}</CardTitle>
              <Badge className="mt-1">{ROLE_LABELS[user.role]}</Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <ProfileForm name={user.name} email={user.email} timezone={(tz?.value as string) ?? "America/Santo_Domingo"} />
        </CardContent>
      </Card>
    </>
  );
}
