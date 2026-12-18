import { GitPullRequest, CircleDot } from "lucide-react";
import { repoFromUrl, type GhIssue } from "@/lib/github";
import { Card } from "@/components/ui/card";
import { timeAgo } from "@/lib/utils";

export function IssueList({ items, empty }: { items: GhIssue[]; empty: string }) {
  if (!items.length) return <p className="py-10 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <Card className="divide-y divide-border">
      {items.map((i) => (
        <a key={i.id} href={i.html_url} target="_blank" rel="noreferrer" className="flex items-center gap-3 p-3 hover:bg-accent/40">
          {i.pull_request ? <GitPullRequest className="size-4 text-success" /> : <CircleDot className="size-4 text-success" />}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px]">{i.title}</p>
            <p className="text-[11px] text-muted-foreground">
              {repoFromUrl(i.repository_url)}#{i.number} · {i.user.login} · {i.comments} comentarios
            </p>
          </div>
          <span className="text-[11px] text-muted-foreground">{timeAgo(new Date(i.updated_at))}</span>
        </a>
      ))}
    </Card>
  );
}
