import Link from "next/link";
import { isNotNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { githubFor, type GhRun } from "@/lib/github";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { ConnectGithub } from "@/components/github/connect";
import { RunBadge } from "@/components/github/run-badge";
import { timeAgo } from "@/lib/utils";

export const metadata = { title: "Actions y deploys" };

export default async function ActionsPage() {
  const { user } = await requireUser();
  const gh = await githubFor(user.id);
  if (!gh) return <ConnectGithub />;
  const projects = await db().select({ repo: schema.projects.repo, name: schema.projects.name, color: schema.projects.color }).from(schema.projects).where(isNotNull(schema.projects.repo));
  const repos = [...new Set(projects.map((p) => p.repo!))];
  const all = (
    await Promise.all(repos.map(async (r) => (await gh.runs(r, 8).catch(() => [] as GhRun[])).map((run) => ({ run, repo: r }))))
  ).flat().sort((a, b) => b.run.created_at.localeCompare(a.run.created_at));
  return (
    <>
      <PageHeader title="Actions y deploys" description="Ejecuciones recientes de los repos vinculados a tus proyectos." />
      {repos.length === 0 ? (
        <p className="text-sm text-muted-foreground">Vincula un repo a un proyecto (en el proyecto › Ajustes › Repositorio, o desde la página del repo).</p>
      ) : (
        <Card className="divide-y divide-border">
          {all.slice(0, 60).map(({ run, repo }) => {
            const p = projects.find((x) => x.repo === repo);
            return (
              <div key={run.id} className="flex items-center gap-3 p-3">
                <RunBadge run={run} />
                <div className="min-w-0 flex-1">
                  <a href={run.html_url} target="_blank" rel="noreferrer" className="block truncate text-[13px] hover:underline">
                    {run.name} · {run.display_title}
                  </a>
                  <p className="text-[11px] text-muted-foreground">
                    <Link href={`/github/${repo}`} className="hover:underline">
                      {repo}
                    </Link>{" "}
                    · {run.head_branch} · {run.event} · #{run.run_number}
                  </p>
                </div>
                {p && <span className="size-2 rounded-full" style={{ background: p.color }} title={p.name} />}
                <span className="text-[11px] text-muted-foreground">{timeAgo(new Date(run.created_at))}</span>
              </div>
            );
          })}
        </Card>
      )}
    </>
  );
}
