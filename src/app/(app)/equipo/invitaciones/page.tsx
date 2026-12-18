import { desc } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { can, ROLE_LABELS } from "@/lib/auth/permissions";
import { revokeInvitation } from "@/lib/actions/team";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty";
import { InviteForm } from "@/components/team/invite-form";
import { timeAgo } from "@/lib/utils";
import { Users } from "lucide-react";

export const metadata = { title: "Invitaciones" };

export default async function InvitesPage() {
  const { user } = await requireUser();
  if (!can(user.role, "users.manage")) return <EmptyState icon={Users} title="Solo el Owner invita al equipo" />;
  const invites = await db().select().from(schema.invitations).orderBy(desc(schema.invitations.createdAt));
  return (
    <>
      <PageHeader title="Invitaciones" description="La persona entra con Google o GitHub usando ese correo y activa su 2FA." />
      <div className="grid gap-4">
        <Card>
          <CardContent className="pt-5">
            <InviteForm />
          </CardContent>
        </Card>
        {invites.length > 0 && (
          <Card className="divide-y divide-border">
            {invites.map((i) => (
              <div key={i.id} className="flex items-center gap-3 p-3">
                <span className="flex-1 text-[13px]">{i.email}</span>
                <Badge>{ROLE_LABELS[i.role]}</Badge>
                {i.acceptedAt ? <Badge tone="success">Aceptada</Badge> : <span className="text-xs text-muted-foreground">enviada {timeAgo(i.createdAt)}</span>}
                {!i.acceptedAt && (
                  <form action={revokeInvitation}>
                    <input type="hidden" name="id" value={i.id} />
                    <Button size="sm" variant="ghost" className="text-destructive">
                      Retirar
                    </Button>
                  </form>
                )}
              </div>
            ))}
          </Card>
        )}
      </div>
    </>
  );
}
