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
            className={cn("relative flex min-w-32 items-center gap-2.5 px-3 py-3 text-sm text-muted-foreground transition-colors hover:bg-accent/50", active && "text-foreground")}
          >
            <meta.icon className="size-5 shrink-0" style={active ? { color: meta.color } : undefined} />
            <div className="min-w-0 flex-1">
              <span className={cn("block truncate", active && "font-semibold")} style={active ? { color: meta.color } : undefined}>
                {meta.label}
              </span>
              {c !== "primary" && (!!t?.unread || t?.preview) && (
                <p className="mt-0.5 flex items-center gap-1.5 text-xs">
                  {!!t?.unread && (
                    <span className="shrink-0 rounded-full px-1.5 py-px text-[10.5px] font-medium tabular-nums text-white" style={{ background: meta.color }} title={`${t.unread} sin leer`}>
                      {t.unread > 999 ? "999+" : t.unread}
                    </span>
                  )}
                  {t?.preview && <span className="truncate text-muted-foreground">{t.preview}</span>}
                </p>
              )}
            </div>
            {active && <span className="absolute inset-x-3 bottom-0 h-[3px] rounded-t" style={{ background: meta.color }} />}
          </Link>
        );
      })}
    </div>
  );
}
