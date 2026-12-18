import Link from "next/link";
import type { CalItem } from "@/lib/calendar";
import { timeOf } from "@/lib/dates";

export function EventChip({ item, compact }: { item: CalItem; compact?: boolean }) {
  const content = (
    <span
      className="flex items-start gap-1.5 rounded-md border-l-2 bg-muted/60 px-1.5 py-1 text-[11px] leading-tight hover:bg-muted"
      style={{ borderColor: item.color }}
      title={[item.title, item.location, item.account].filter(Boolean).join(" · ")}
    >
      {!item.allDay && <span className="shrink-0 tabular-nums text-muted-foreground">{timeOf(item.start)}</span>}
      <span className={compact ? "truncate" : "line-clamp-2"}>{item.title}</span>
    </span>
  );
  if (!item.href) return content;
  const external = item.href.startsWith("http");
  return external ? (
    <a href={item.href} target="_blank" rel="noreferrer" className="block">
      {content}
    </a>
  ) : (
    <Link href={item.href} className="block">
      {content}
    </Link>
  );
}
