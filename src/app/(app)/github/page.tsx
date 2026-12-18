import Link from "next/link";
import { isNotNull } from "drizzle-orm";
import { Lock, Search, Star } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { githubFor } from "@/lib/github";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ConnectGithub } from "@/components/github/connect";
import { timeAgo } from "@/lib/utils";

export const metadata = { title: "GitHub" };

export default async function GithubPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { user } = await requireUser();
  const gh = await githubFor(user.id);
  if (!gh) return (<><PageHeader title="GitHub" /><ConnectGithub /></>);
  const { q } = await searchParams;
  const [repos, linked] = await Promise.all([
    gh.repos(),
    db().select({ repo: schema.projects.repo, name: schema.projects.name, slug: schema.projects.slug, color: schema.projects.color }).from(schema.projects).where(isNotNull(schema.projects.repo)),
  ]);
  const filter = q?.toLowerCase();
  const list = repos.filter((r) => !r.archived && (!filter || r.full_name.toLowerCase().includes(filter) || (r.description ?? "").toLowerCase().includes(filter)));
  return (
    <>
      <PageHeader title="Repositorios" description={`${repos.length} repos con acceso`} />
      <form className="relative mb-3 max-w-sm">
        <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
        <Input name="q" defaultValue={q} placeholder="Buscar repo…" className="pl-8" />
      </form>
      <Card className="divide-y divide-border">
        {list.map((r) => {
          const projects = linked.filter((l) => l.repo?.toLowerCase() === r.full_name.toLowerCase());
          return (
            <Link key={r.id} href={`/github/${r.full_name}`} className="flex items-center gap-3 p-3 hover:bg-accent/40">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={r.owner.avatar_url} alt="" className="size-6 rounded-full" />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 wrap-anywhere text-[13px] font-medium">
                  {r.full_name} {r.private && <Lock className="size-3 text-muted-foreground" />}
                </p>
                <p className="truncate text-xs text-muted-foreground">{r.description ?? "—"}</p>
              </div>
              {projects.map((p) => (
                <span key={p.slug} className="hidden items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[10px] sm:flex">
                  <span className="size-1.5 rounded-full" style={{ background: p.color }} /> {p.name}
                </span>
              ))}
              <span className="hidden w-20 text-xs text-muted-foreground lg:block">{r.language}</span>
              <span className="hidden items-center gap-1 text-xs text-muted-foreground md:flex">
                <Star className="size-3" /> {r.stargazers_count}
              </span>
              <span className="w-24 text-right text-[11px] text-muted-foreground">{timeAgo(new Date(r.pushed_at))}</span>
            </Link>
          );
        })}
      </Card>
    </>
  );
}
