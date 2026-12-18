import Link from "next/link";
import { PenSquare, Search, Settings } from "lucide-react";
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
  composing,
  children,
}: {
  accounts: MailAccount[];
  counts: UnifiedCounts | null;
  current?: MailFolder;
  cuenta?: string;
  etiqueta?: string;
  q?: string;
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
      <aside className="hidden w-56 shrink-0 flex-col overflow-y-auto border-r border-border bg-sidebar/60 py-3 px-2 md:flex">
        <Link
          href="/correo/redactar"
          className="mx-1 mb-4 flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90"
        >
          <PenSquare className="size-5" /> Redactar
        </Link>
        {groups.map((g, gi) => (
          <nav key={gi} className="grid gap-0.5">
            {g.title && <p className="mt-3 px-6 pb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{g.title}</p>}
            {g.items.map((f) => {
              const meta = FOLDER_META[f];
              const n = count(f);
              const active = current === f && !etiqueta;
              return (
                <Link
                  key={f}
                  href={mailHref({ carpeta: f === "inbox" ? undefined : f, cuenta })}
                  className={cn(
                    "flex h-9 items-center gap-3 rounded-lg px-3 text-[13px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
                    active && "bg-accent font-semibold text-foreground hover:bg-accent",
                    !!n && "font-semibold text-foreground",
                  )}
                >
                  <meta.icon className="size-[18px] shrink-0" />
                  <span className="flex-1 truncate">{meta.label}</span>
                  {!!n && <span className="text-xs tabular-nums">{n.toLocaleString("es-DO")}</span>}
                </Link>
              );
            })}
          </nav>
        ))}
        {labels.length > 0 && (
          <nav className="mt-3 grid gap-0.5">
            <p className="px-6 pb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Etiquetas</p>
            {labels.map((l) => (
              <Link
                key={`${l.accountId}-${l.id}`}
                href={mailHref({ etiqueta: l.id, cuenta: l.accountId })}
                className={cn(
                  "flex h-9 items-center gap-3 rounded-lg px-3 text-[13px] text-muted-foreground hover:bg-accent hover:text-foreground",
                  etiqueta === l.id && "bg-accent font-semibold text-foreground",
                )}
                title={l.email}
              >
                <span className="size-3 shrink-0 rotate-45 rounded-[2px]" style={{ background: l.color ?? "var(--muted-foreground)" }} />
                <span className="flex-1 truncate">{l.name}</span>
                {l.unread > 0 && <span className="text-xs tabular-nums">{l.unread}</span>}
              </Link>
            ))}
          </nav>
        )}
        <nav className="mt-3 grid grid-cols-1 gap-0.5 border-t border-border pt-3">
          <p className="px-6 pb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Cuentas</p>
          <Link href={mailHref({ carpeta: current === "inbox" ? undefined : current })} className={cn("flex h-8 items-center gap-3 rounded-lg px-3 text-[13px] text-muted-foreground hover:bg-accent", !cuenta && "text-foreground")}>
            <span className="size-2.5 rounded-lg border border-muted-foreground" /> Todas
          </Link>
          {accounts.map((a) => (
            <Link
              key={a.id}
              href={mailHref({ carpeta: current === "inbox" ? undefined : current, cuenta: a.id })}
              className={cn("flex h-8 items-center gap-3 rounded-lg px-3 text-[13px] text-muted-foreground hover:bg-accent", cuenta === a.id && "bg-accent text-foreground")}
            >
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: a.color }} />
              <span title={a.email} className="truncate">{a.email}</span>
              {a.lastError && <span className="ml-auto text-destructive">!</span>}
            </Link>
          ))}
          <Link href="/correo/cuentas" className="flex h-8 items-center gap-3 rounded-lg px-3 text-[13px] text-muted-foreground hover:bg-accent">
            <Settings className="size-4" /> Gestionar cuentas
          </Link>
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <form action="/correo" className="flex items-center gap-2 px-3 pt-3 md:px-4">
          {cuenta && <input type="hidden" name="cuenta" value={cuenta} />}
          <div className="relative w-full max-w-none">
            <Search className="absolute left-4 top-3 size-4 text-muted-foreground" />
            <input
              name="q"
              defaultValue={q}
              placeholder="Buscar correo"
              className="h-11 w-full rounded-lg border border-transparent bg-muted/60 pl-11 pr-4 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-border focus:bg-background"
            />
          </div>
        </form>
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
          <Link href="/correo/cuentas" className="flex shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground">
            <Settings className="size-3.5" /> Cuentas
          </Link>
        </nav>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-24 pt-3 md:px-4 md:pb-6">{children}</div>
        {!composing && <Link
          href="/correo/redactar"
          className="fixed bottom-5 right-5 z-30 flex items-center gap-2 rounded-xl bg-primary px-5 py-3.5 text-sm font-medium text-primary-foreground shadow-lg md:hidden"
        >
          <PenSquare className="size-5" /> Redactar
        </Link>}
      </div>
    </div>
  );
}
