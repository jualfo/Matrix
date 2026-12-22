import { requireUser } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { getProjectBySlug } from "@/lib/queries";
import { envRows } from "@/lib/env-vars";
import { Forbidden } from "@/components/forbidden";
import { EnvBoard } from "@/components/env/env-board";

export default async function ProjectEnvPage({ params }: { params: Promise<{ slug: string }> }) {
  const { user } = await requireUser();
  if (!can(user.role, "infra.manage")) return <Forbidden what="Variables de entorno" />;
  const p = await getProjectBySlug((await params).slug);
  const all = await envRows();
  return <EnvBoard rows={all.filter((r) => r.projectIds.includes(p.id))} library={all} projectId={p.id} projectName={p.slug} />;
}
