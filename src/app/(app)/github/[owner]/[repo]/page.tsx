import { asc, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { githubFor } from "@/lib/github";
import { linkRepoToProject } from "@/lib/actions/github";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ConnectGithub } from "@/components/github/connect";
import { RepoPanel } from "@/components/github/repo-panel";
import Link from "next/link";

export default async function RepoPage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { user } = await requireUser();
  const { owner, repo } = await params;
  const full = `${owner}/${repo}`;
  const gh = await githubFor(user.id);
  if (!gh) return <ConnectGithub />;
  const projects = await db().select({ id: schema.projects.id, name: schema.projects.name, slug: schema.projects.slug, repo: schema.projects.repo }).from(schema.projects).where(ne(schema.projects.status, "archived")).orderBy(asc(schema.projects.name));
  const linked = projects.filter((p) => p.repo?.toLowerCase() === full.toLowerCase());
  return (
    <>
      <PageHeader
        title={full}
        actions={
          linked.length ? (
            linked.map((p) => (
              <Button key={p.id} asChild variant="outline" size="sm">
                <Link href={`/proyectos/${p.slug}`}>Proyecto: {p.name}</Link>
              </Button>
            ))
          ) : (
            <form action={linkRepoToProject} className="flex gap-2">
              <input type="hidden" name="repo" value={full} />
              <Select name="projectId" className="h-8 w-48" required defaultValue="">
                <option value="" disabled>
                  Vincular a un proyecto…
                </option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
              <Button size="sm" variant="secondary">
                Vincular
              </Button>
            </form>
          )
        }
      />
      <RepoPanel gh={gh} repo={full} />
    </>
  );
}
