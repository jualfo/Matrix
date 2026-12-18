import Link from "next/link";
import type { UnifiedCounts } from "@/lib/mail";
import { TAB_META, mailHref } from "@/lib/mail/folders";
import { MAIL_CATEGORIES, type MailCategory } from "@/lib/mail/types";
import { cn } from "@/lib/utils";

/** Pestañas de la bandeja: Principal, Promociones, Social, Notificaciones, Foros. */
export function CategoryTabs({ current, counts, cuenta }: { current: MailCategory; counts: UnifiedCounts | null; cuenta?: string }) {
  return (
    <nav aria-label="Categorías" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.25rem),1fr))] gap-1 rounded-xl border bg-muted/50 p-1">
      {MAIL_CATEGORIES.map(c => {
        const meta = TAB_META[c];
        const t = counts?.tabs[c];
        const active = current === c;
        return (
          <Link key={c} href={mailHref({ tab: c === "primary" ? undefined : c, cuenta })}
            aria-current={active ? "page" : undefined} title={t?.preview || meta.label}
            className={cn("flex min-h-10 min-w-0 items-center gap-1.5 rounded-lg px-2 text-xs transition-colors",
              active ? "bg-card font-semibold shadow-sm ring-1 ring-border" : "text-muted-foreground hover:bg-card/70 hover:text-foreground")}>
            <meta.icon size={15} className="shrink-0" style={{ color: meta.color }} />
            <span className="min-w-0 wrap-anywhere">{meta.label}</span>
            {!!t?.unread && <span className="ml-auto shrink-0 rounded-md bg-muted px-1 text-[10px] tabular-nums" aria-label={`${t.unread} sin leer`}>{t.unread > 99 ? "99+" : t.unread}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
