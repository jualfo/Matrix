import { Activity, FolderKanban, KeyRound, ListChecks, LogIn, Settings, ShieldCheck } from "lucide-react";
import { timeAgo } from "@/lib/utils";
import type { Activity as ActivityRow } from "@/db/schema";

const ICONS = {
  auth: LogIn,
  project: FolderKanban,
  task: ListChecks,
  vault: KeyRound,
  settings: Settings,
  security: ShieldCheck,
} as const;

export type FeedItem = { activity: ActivityRow; actorName: string | null; actorImage: string | null };

export function ActivityList({ items, compact = false }: { items: FeedItem[]; compact?: boolean }) {
  if (!items.length) return <p className="py-6 text-center text-xs text-muted-foreground">Todavía no hay actividad.</p>;
  return (
    <ol className="relative grid gap-0">
      {items.map(({ activity: a, actorName }, i) => {
        const Icon = ICONS[a.entityType as keyof typeof ICONS] ?? Activity;
        const danger = a.verb.endsWith(".failed") || a.verb.endsWith(".denied");
        return (
          <li key={a.id} className="relative flex gap-3 rounded-lg pb-4 transition-colors hover:bg-muted/40">
            {i < items.length - 1 && <span className="absolute left-[13px] top-7 h-[calc(100%-20px)] w-px bg-border" />}
            <span
              className={`grid size-7 shrink-0 place-items-center rounded-full border border-border bg-card ${danger ? "text-destructive" : "text-muted-foreground"}`}
            >
              <Icon className="size-3.5" />
            </span>
            <div className="min-w-0 pt-1">
              <p className="text-[13px] leading-snug">
                {!compact && actorName && <span className="font-medium">{actorName} · </span>}
                {a.summary}
              </p>
              <p className="text-[11px] text-muted-foreground" title={a.createdAt.toLocaleString("es-DO", { timeZone: "America/Santo_Domingo" })}>
                {timeAgo(a.createdAt)}
                {!compact && a.ip && <span className="ml-2 font-mono">{a.ip}</span>}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
