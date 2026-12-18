import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getProjectBySlug } from "@/lib/queries";
import { githubFor } from "@/lib/github";
import { ConnectGithub } from "@/components/github/connect";
import { RepoPanel } from "@/components/github/repo-panel";
import { EmptyState } from "@/components/ui/empty";
import { Button } from "@/components/ui/button";
import { GitBranch } from "lucide-react";

export default async function ProjectGithub({ params }: { params: Promise<{ slug: string }> }) {
  const { user } = await requireUser();
  const p = await getProjectBySlug((await params).slug);
  const gh = await githubFor(user.id);
  if (!gh) return <ConnectGithub />;
  if (!p.repo)
    return (
      <EmptyState
        icon={GitBranch}
        title="Sin repositorio vinculado"
        description="Elige el repo en los ajustes del proyecto o desde GitHub › Repositorios."
        action={
          <Button asChild>
            <Link href={`/proyectos/${p.slug}/ajustes`}>Vincular repo</Link>
          </Button>
        }
      />
    );
  const problem = await gh.repo(p.repo).then(
    () => null,
    (err: unknown) => (err instanceof Error ? err.message : "error"),
  );
  if (problem) return <p className="text-sm text-destructive">No se pudo leer {p.repo}: {problem}</p>;
  return <RepoPanel gh={gh} repo={p.repo} />;
}
