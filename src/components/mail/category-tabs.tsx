import Link from "next/link";
import type { UnifiedCounts } from "@/lib/mail";
import { TAB_META, mailHref } from "@/lib/mail/folders";
import { MAIL_CATEGORIES, type MailCategory } from "@/lib/mail/types";
import { cn } from "@/lib/utils";

/** Pestañas de la bandeja: Principal, Promociones, Social, Notificaciones, Foros. */
export function CategoryTabs({ current, counts, cuenta }: { current: MailCategory; counts: UnifiedCounts | null; cuenta?: string }) {
  return (
    <div className="mb-0 grid grid-cols-5 overflow-x-auto rounded-t-2xl border border-b-0 border-border bg-card/40">
      {MAIL_CATEGORIES.map((c) => {
        const meta = TAB_META[c];
        const t = counts?.tabs[c];
        const active = current === c;
        return (
          <Link
            key={c}
            href={mailHref({ tab: c === "primary" ? undefined : c, cuenta })}
            className={cn("relative flex min-w-36 items-center gap-3 px-4 py-3 text-sm text-muted-foreground transition-colors hover:bg-accent/50", active && "text-foreground")}
          >
            <meta.icon className="size-5 shrink-0" style={active ? { color: meta.color } : undefined} />
            <div className="min-w-0">
              <p className="flex items-center gap-2">
                <span className={cn("truncate", active && "font-semibold")} style={active ? { color: meta.color } : undefined}>
                  {meta.label}
                </span>
                {c !== "primary" && !!t?.unread && (
                  <span className="shrink-0 rounded-full px-2 py-px text-[11px] font-medium text-white" style={{ background: meta.color }}>
                    {t.unread} nuevas
                  </span>
                )}
              </p>
              {c !== "primary" && t?.preview && <p className="truncate text-xs text-muted-foreground">{t.preview}</p>}
            </div>
            {active && <span className="absolute inset-x-3 bottom-0 h-[3px] rounded-t" style={{ background: meta.color }} />}
          </Link>
        );
      })}
    </div>
  );
}
