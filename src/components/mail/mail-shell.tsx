import { MailSearch } from "./mail-search";
import type { MailFilters } from "@/lib/mail/search";
import Link from "next/link";
import { Clock, Settings } from "lucide-react";
import { InboxSidebar } from "./inbox-sidebar";
import type { MailAccount } from "@/db/schema";
import type { UnifiedCounts } from "@/lib/mail";
import { FOLDER_META, mailHref } from "@/lib/mail/folders";
import type { MailFolder } from "@/lib/mail/types";
import { cn } from "@/lib/utils";

/** Diseño tipo Gmail: barra izquierda con carpetas, iconos y contadores; búsqueda arriba. */
export function MailShell({
  accounts,
  counts,
  current,
  cuenta,
  etiqueta,
  q,
  filters,
  composing,
  children,
}: {
  accounts: MailAccount[];
  counts: UnifiedCounts | null;
  current?: MailFolder;
  cuenta?: string;
  etiqueta?: string;
  q?: string;
  filters?: MailFilters;
  composing?: boolean;
  children: React.ReactNode;
}) {
  const count = (f: MailFolder): number | undefined => {
    if (!counts) return undefined;
    if (f === "inbox") return counts.inboxUnread;
    if (f === "drafts") return counts.drafts;
    if (f === "spam") return counts.spam;
    return counts.folders[f];
  };
  const groups: { title?: string; items: MailFolder[] }[] = [
    { items: ["inbox", "starred", "snoozed", "important", "sent", "drafts"] },
    { items: ["all", "spam", "trash", "archive"] },
    { title: "Categorías", items: ["cat_purchases", "cat_social", "cat_updates", "cat_forums", "cat_promotions"] },
  ];
  const labels = (counts?.labels ?? []).filter((l) => !cuenta || l.accountId === cuenta);

  return (
    <div className="flex h-full min-h-0 min-w-0">
      <InboxSidebar
        folders={groups[0].items.map((f) => ({ key: f, folder: f, label: FOLDER_META[f].label, href: mailHref({ carpeta: f === "inbox" ? undefined : f, cuenta }), count: count(f), strong: f === "inbox" || f === "drafts", active: current === f && !etiqueta }))}
        sections={[
          { key: "cat", title: "Categorías", icon: "categories", defaultOpen: true, items: groups[2].items.map((f) => ({ key: f, folder: f, label: FOLDER_META[f].label, href: mailHref({ carpeta: f, cuenta }), count: count(f), active: current === f && !etiqueta })) },
          { key: "labels", title: "Etiquetas", icon: "labels", items: labels.map((l) => ({ key: `${l.accountId}-${l.id}`, label: l.name, href: mailHref({ etiqueta: l.id, cuenta: l.accountId }), color: l.color ?? undefined, count: l.unread, strong: true, active: etiqueta === l.id, title: l.email })) },
          { key: "more", title: "Más", icon: "more", items: groups[1].items.map((f) => ({ key: f, folder: f, label: FOLDER_META[f].label, href: mailHref({ carpeta: f, cuenta }), count: count(f), active: current === f && !etiqueta })) },
          {
            key: "accounts",
            title: "Cuentas",
            icon: "accounts",
            defaultOpen: !!cuenta,
            items: [
              { key: "all", label: "Todas", href: mailHref({ carpeta: current === "inbox" ? undefined : current }), color: "transparent", active: !cuenta },
              ...accounts.map((a) => ({ key: a.id, label: a.email, href: mailHref({ carpeta: current === "inbox" ? undefined : current, cuenta: a.id }), color: a.color, active: cuenta === a.id, title: a.email, error: !!a.lastError })),
            ],
          },
        ]}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <MailSearch composing={composing} key={JSON.stringify([cuenta,q,filters])} cuenta={cuenta} q={q} filters={filters} />
        {/* Móvil: carpetas en una tira deslizable */}
        <nav className="flex gap-1.5 overflow-x-auto px-3 pt-3 [scrollbar-width:none] md:hidden" aria-label="Carpetas">
          {(["inbox", "starred", "important", "sent", "drafts", "all", "spam", "trash"] as MailFolder[]).map((f) => {
            const meta = FOLDER_META[f];
            const n = count(f);
            const active = current === f && !etiqueta;
            return (
              <Link
                key={f}
                href={mailHref({ carpeta: f === "inbox" ? undefined : f, cuenta })}
                className={cn("flex shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground", active && "border-sky-500/40 bg-accent font-medium text-foreground")}
              >
                <meta.icon className="size-3.5" />
                {meta.label}
                {!!n && <span className="tabular-nums">{n > 999 ? "999+" : n}</span>}
              </Link>
            );
          })}
          <Link href="/correo/programados" className="flex shrink-0 items-center gap-2 rounded-lg border px-3 text-xs"><Clock className="size-4" /> Programados</Link>
          <Link href="/correo/cuentas" className="flex shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground">
            <Settings className="size-3.5" /> Cuentas
          </Link>
        </nav>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-24 pt-3 md:px-4 md:pb-6">{children}</div>
      </div>
    </div>
  );
}
