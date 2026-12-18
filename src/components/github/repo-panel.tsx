import { ExternalLink, GitCommitHorizontal, GitPullRequest, CircleDot, Tag } from "lucide-react";
import type { GithubClient } from "@/lib/github";
import { conventional } from "@/lib/github";
import { rerunWorkflow } from "@/lib/actions/github";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RunBadge } from "./run-badge";
import { DispatchForm } from "./dispatch-form";
import { NewIssue } from "./new-issue";
import { ReleaseNotesAI } from "./release-notes";
import { timeAgo } from "@/lib/utils";

/** Todo de un repo en un panel: commits, PRs, issues, Actions, releases y changelog. */
export async function RepoPanel({ gh, repo }: { gh: GithubClient; repo: string }) {
  const info = await gh.repo(repo);
  const [commits, pulls, issues, runs, workflows, branches, releases] = await Promise.all([
    gh.commits(repo, 30).catch(() => []),
    gh.pulls(repo).catch(() => []),
    gh.issues(repo).then((l) => l.filter((i) => !i.pull_request)).catch(() => []),
    gh.runs(repo).catch(() => []),
    gh.workflows(repo).catch(() => []),
    gh.branches(repo).catch(() => []),
    gh.releases(repo).catch(() => []),
  ]);

  // Changelog: agrupa los commits recientes por tipo (feat, fix…).
  const groups = new Map<string, string[]>();
  for (const c of commits) {
    const { group, text } = conventional(c.commit.message);
    if (/^merge /i.test(text)) continue;
    groups.set(group, [...(groups.get(group) ?? []), text]);
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Badge>{info.private ? "Privado" : "Público"}</Badge>
        {info.language && <span>{info.language}</span>}
        <span>Rama principal: {info.default_branch}</span>
        <span>Último push {timeAgo(new Date(info.pushed_at))}</span>
        {info.homepage && (
          <a href={info.homepage} target="_blank" rel="noreferrer" className="hover:underline">
            {info.homepage}
          </a>
        )}
        <a href={info.html_url} target="_blank" rel="noreferrer" className="ml-auto flex items-center gap-1 hover:text-foreground">
          Abrir en GitHub <ExternalLink className="size-3" />
        </a>
      </div>
      {info.description && <p className="text-[13px] text-muted-foreground">{info.description}</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Actions y deploys</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <DispatchForm repo={repo} workflows={workflows.map((w) => ({ id: w.id, name: w.name }))} branches={branches.map((b) => b.name)} defaultBranch={info.default_branch} />
            <ul className="grid gap-1">
              {runs.slice(0, 8).map((r) => (
                <li key={r.id} className="flex items-center gap-2 text-[13px]">
                  <RunBadge run={r} />
                  <a href={r.html_url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate hover:underline">
                    {r.name} · {r.display_title}
                  </a>
                  <span className="text-[11px] text-muted-foreground">
                    {r.head_branch} · {timeAgo(new Date(r.created_at))}
                  </span>
                  {r.status === "completed" && r.conclusion !== "success" && (
                    <form action={rerunWorkflow}>
                      <input type="hidden" name="repo" value={repo} />
                      <input type="hidden" name="runId" value={r.id} />
                      <Button size="sm" variant="ghost" className="h-6 px-2 text-[11px]">
                        Repetir
                      </Button>
                    </form>
                  )}
                </li>
              ))}
              {!runs.length && <li className="text-xs text-muted-foreground">Sin ejecuciones.</li>}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <GitPullRequest className="size-4" /> Pull requests abiertos ({pulls.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-1">
            {pulls.map((p) => (
              <a key={p.id} href={p.html_url} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-[13px] hover:underline">
                <span className="text-muted-foreground">#{p.number}</span>
                <span className="min-w-0 flex-1 truncate">{p.title}</span>
                <span className="text-[11px] text-muted-foreground">
                  {p.head.ref} → {p.base.ref}
                </span>
              </a>
            ))}
            {!pulls.length && <p className="text-xs text-muted-foreground">Ninguno.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CircleDot className="size-4" /> Issues abiertas ({issues.length})
            </CardTitle>
            <NewIssue repo={repo} />
          </CardHeader>
          <CardContent className="grid gap-1">
            {issues.map((i) => (
              <a key={i.id} href={i.html_url} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-[13px] hover:underline">
                <span className="text-muted-foreground">#{i.number}</span>
                <span className="min-w-0 flex-1 truncate">{i.title}</span>
                {i.labels.slice(0, 2).map((l) => (
                  <span key={l.name} className="rounded px-1.5 text-[10px]" style={{ background: `#${l.color}33`, color: `#${l.color}` }}>
                    {l.name}
                  </span>
                ))}
              </a>
            ))}
            {!issues.length && <p className="text-xs text-muted-foreground">Ninguna.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <GitCommitHorizontal className="size-4" /> Últimos commits
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-1">
            {commits.slice(0, 10).map((c) => (
              <a key={c.sha} href={c.html_url} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-[13px] hover:underline">
                <span className="font-mono text-[11px] text-muted-foreground">{c.sha.slice(0, 7)}</span>
                <span className="min-w-0 flex-1 truncate">{c.commit.message.split("\n")[0]}</span>
                <span className="text-[11px] text-muted-foreground">{timeAgo(new Date(c.commit.author.date))}</span>
              </a>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Tag className="size-4" /> Changelog
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            {releases.length > 0 && (
              <div className="grid content-start gap-3">
                {releases.slice(0, 4).map((r) => (
                  <div key={r.id}>
                    <a href={r.html_url} target="_blank" rel="noreferrer" className="text-[13px] font-medium hover:underline">
                      {r.name || r.tag_name}
                    </a>
                    <span className="ml-2 text-[11px] text-muted-foreground">{timeAgo(new Date(r.published_at))}</span>
                    {r.body && <p className="mt-1 line-clamp-4 whitespace-pre-wrap text-xs text-muted-foreground">{r.body}</p>}
                  </div>
                ))}
              </div>
            )}
            <div className="grid content-start gap-3">
              <p className="text-xs text-muted-foreground">Desde los últimos {commits.length} commits:</p>
              {[...groups.entries()].map(([g, items]) => (
                <div key={g}>
                  <p className="text-xs font-medium">{g}</p>
                  <ul className="ml-4 list-disc text-xs text-muted-foreground">
                    {items.slice(0, 8).map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <ReleaseNotesAI repo={repo} hasRelease={releases.some((r) => !r.draft)} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
