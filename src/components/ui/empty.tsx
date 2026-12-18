import type { LucideIcon } from "lucide-react";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-muted/20 px-4 py-10 sm:py-14 text-center">
      <div className="grid size-12 place-items-center rounded-2xl border bg-card shadow-sm ring-4 ring-muted/50">
        <Icon className="size-5 text-muted-foreground" />
      </div>
      <div className="grid min-w-0 gap-1">
        <p className="font-medium">{title}</p>
        {description && <p className="max-w-sm text-xs text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}
