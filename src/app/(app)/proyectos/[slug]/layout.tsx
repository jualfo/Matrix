import { getProjectBySlug } from "@/lib/queries";
import { requireUser } from "@/lib/auth";
import { ProjectTabs } from "@/components/projects/project-tabs";
import { Badge } from "@/components/ui/badge";
import { STATUS_LABELS } from "@/components/projects/project-form";

const TONE = { active: "success", paused: "warning", done: "info", archived: "neutral" } as const;

export default async function ProjectLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  await requireUser();
  const { slug } = await params;
  const p = await getProjectBySlug(slug);
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl font-mono text-xs font-bold text-white" style={{ background: p.color }}>
          {p.key.slice(0, 3)}
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold tracking-tight">{p.name}</h1>
          <p className="text-xs text-muted-foreground">
            {p.client ?? "Proyecto propio"} · <span className="font-mono">{p.key}</span>
          </p>
        </div>
        <Badge tone={TONE[p.status]} className="ml-auto">
          {STATUS_LABELS[p.status]}
        </Badge>
      </div>
      <ProjectTabs slug={p.slug} />
      {children}
    </div>
  );
}
