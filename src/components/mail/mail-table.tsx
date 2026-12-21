"use client";
import { SelectionToolbar } from "@/components/arc/selection-toolbar/selection-toolbar";
import { SwipeActions, SwipeActionsRow } from "@/components/arc/swipe-actions/swipe-actions";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { conversations } from "@/lib/mail/threads";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Archive, ChevronLeft, ChevronRight, ChevronsRight, Loader2, Mail, MailOpen, OctagonAlert, Paperclip, RotateCw, Star, Trash2 } from "lucide-react";
import { bulkMail, type BulkMailAction } from "@/lib/actions/mail";
import type { MailSummary } from "@/lib/mail/types";
import { TAB_META } from "@/lib/mail/folders";
import { cn } from "@/lib/utils";

function when(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const tz = "America/Santo_Domingo";
  const same = d.toLocaleDateString("en-CA", { timeZone: tz }) === now.toLocaleDateString("en-CA", { timeZone: tz });
  if (same) return d.toLocaleTimeString("es-DO", { hour: "numeric", minute: "2-digit", timeZone: tz });
  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleDateString("es-DO", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }), timeZone: tz });
}

/** Lista tipo Gmail: selección múltiple, estrella, importante, chips y acciones al pasar el ratón. */
export function MailTable({
  active,
  messages,
  accounts,
  back,
  total,
  from,
  next,
  prev,
  showCategory,
}: {
  active?: string;
  messages: MailSummary[];
  accounts: Record<string, { email: string; color: string }>;
  back: string;
  total: number;
  from: number;
  next?: string;
  prev?: string;
  showCategory?: boolean;
}) {
  const router = useRouter();
  const [trash, setTrash] = useState<string[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [optimistic, setOptimistic] = useState<Record<string, Partial<MailSummary> & { gone?: boolean }>>({});

  const rows = messages.map((m) => ({ ...m, unread: m.id === active ? false : m.unread, ...optimistic[m.id] })).filter((m) => !m.gone);
  const groups = conversations(rows);
  const all = rows.length > 0 && rows.every((m) => selected.has(m.id));

  const run = (ids: string[], action: BulkMailAction) => {
    if (!ids.length) return;
    setError(null);
    const patch: Partial<MailSummary> & { gone?: boolean } =
      action === "read" ? { unread: false } : action === "unread" ? { unread: true } : action === "star" ? { starred: true } : action === "unstar" ? { starred: false } : { gone: true };
    setOptimistic((o) => ({ ...o, ...Object.fromEntries(ids.map((id) => [id, { ...o[id], ...patch }])) }));
    setSelected(new Set());
    start(async () => {
      const r = await bulkMail(ids, action);
      if (r.error) {
        setError(r.error);
        setOptimistic({});
      }
      router.refresh();
    });
  };

  const sel = [...selected];
  const anyUnread = rows.some((m) => selected.has(m.id) && m.unread);

  return (
    <div className="@container min-w-0">
      <ConfirmDelete title={trash.length === 1 ? "Mover a la papelera" : `Mover ${trash.length} correos a la papelera`}
        open={trash.length > 0} onClose={() => setTrash([])} onConfirm={() => run(trash, "trash")} />
      <div className="flex min-h-11 flex-wrap items-center gap-1 py-1">
        <input
          type="checkbox"
          aria-label="Seleccionar todo"
          checked={all}
          onChange={() => setSelected(all ? new Set() : new Set(rows.map((m) => m.id)))}
          className="mx-2 size-4 accent-sky-500"
        />
        <ToolBtn label="Actualizar" onClick={() => start(() => router.refresh())}>
          {pending ? <Loader2 className="animate-spin" /> : <RotateCw />}
        </ToolBtn>
        <div className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
          <span className="tabular-nums">
            {rows.length ? `${from + 1}–${from + rows.length}` : "0"} de {total.toLocaleString("es-DO")}
          </span>
          {prev ? (
            <Link href={prev} className="rounded-full p-2 hover:bg-accent" aria-label="Más recientes">
              <ChevronLeft className="size-4" />
            </Link>
          ) : (
            <span className="p-2 opacity-30">
              <ChevronLeft className="size-4" />
            </span>
          )}
          {next ? (
            <Link href={next} className="rounded-full p-2 hover:bg-accent" aria-label="Más antiguos">
              <ChevronRight className="size-4" />
            </Link>
          ) : (
            <span className="p-2 opacity-30">
              <ChevronRight className="size-4" />
            </span>
          )}
        </div>
      </div>
      {error && <p className="border-b border-border bg-destructive/10 px-4 py-2 text-xs text-destructive">{error}</p>}
      {rows.length === 0 ? (
        <p className="py-16 text-center text-sm text-muted-foreground">No hay correos aquí.</p>
      ) : (
        <SwipeActions label="Mensajes">
          {groups.flatMap(group => group.map((m, index) => {
            const acc = accounts[m.accountId];
            const isSel = selected.has(m.id);
            const href = back + (back.includes("?") ? "&" : "?") + new URLSearchParams({ leer: m.id });
            return (
              <SwipeActionsRow key={m.id} label={m.subject || m.from.address}
                fullSwipe={false}
                leading={[
                  { label: m.unread ? "Leer" : "Sin leer", icon: m.unread ? <MailOpen /> : <Mail />, tone: "accent",
                    keepRow: true, onSelect: () => run([m.id], m.unread ? "read" : "unread") },
                ]}
                trailing={[
                  { label: "Archivar", icon: <Archive />, keepRow: true, onSelect: () => run([m.id], "archive") },
                  { label: "Papelera", icon: <Trash2 />, tone: "danger", keepRow: true, onSelect: () => setTrash([m.id]) },
                ]}>
                <div className={cn("flex min-w-0 items-center gap-2 rounded-lg text-[13px] @lg:gap-3", (isSel || active === m.id) && "bg-accent", index > 0 && "ml-3 border-l-2 border-brand/30")}>
                <input
                  type="checkbox"
                  aria-label="Seleccionar"
                  checked={isSel}
                  onChange={() =>
                    setSelected((s) => {
                      const n = new Set(s);
                      if (n.has(m.id)) n.delete(m.id);
                      else n.add(m.id);
                      return n;
                    })
                  }
                  className="hidden size-4 shrink-0 accent-brand @lg:block"
                />
                <button onClick={() => run([m.id], m.starred ? "unstar" : "star")} aria-label="Destacar" className="order-last rounded-lg p-1 hover:bg-accent">
                  <Star className={cn("size-4", m.starred ? "fill-amber-400 text-amber-400" : "text-muted-foreground")} />
                </button>
                <Link prefetch={false} aria-current={active === m.id ? "true" : undefined} href={href} draggable={false} className="flex min-w-0 flex-1 items-center gap-3 rounded-md focus-visible:ring-2">
                  <span className="relative hidden size-9 shrink-0 place-items-center rounded-full bg-muted font-semibold @sm:grid"
                    title={acc?.email}>
                    {(m.from.name || m.from.address || "?").slice(0,1).toUpperCase()}
                    <span className="absolute right-0 bottom-0 size-2.5 rounded-full border-2 border-card" style={{ background: acc?.color }} />
                  </span>
                  <span className="grid min-w-0 flex-1 grid-cols-1 gap-1">
                    <span className="flex items-center gap-1.5">
                      {m.unread && <span className="size-1.5 shrink-0 rounded-full bg-brand" aria-label="Sin leer" />}
                      <span className={cn("min-w-0 flex-1 truncate", m.unread ? "font-semibold" : "text-muted-foreground")}>{m.from.name || m.from.address}</span>
                      {index === 0 && group.length > 1 && <span title="Mensajes de esta conversación en esta página" className="rounded-full bg-muted px-2 text-xs">{group.length}</span>}
                      {m.important && <ChevronsRight className="size-4 text-amber-500" aria-label="Importante" />}
                      {m.hasAttachments && <Paperclip className="size-3 text-muted-foreground" aria-label="Adjunto" />}
                      <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{when(m.date)}</span>
                    </span>
                    <span className={cn("truncate", m.unread && "font-semibold")}>{m.subject || "(sin asunto)"}</span>
                    {m.snippet && <span className="truncate text-xs text-muted-foreground">{m.snippet}</span>}
                    {(!!m.labels?.length || (showCategory && m.category && m.category !== "primary")) &&
                      <span className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
                        {showCategory && m.category && m.category !== "primary" && <span>{TAB_META[m.category].label}</span>}
                        {m.labels?.slice(0,2).map(l => <span key={l} className="truncate rounded-md bg-muted px-1.5">{l}</span>)}
                      </span>}
                  </span>
                </Link>
                </div>
              </SwipeActionsRow>
            );
          }))}
        </SwipeActions>
      )}
      <div className="pointer-events-none sticky bottom-3 z-20 mt-2 flex justify-center px-2 [&>*]:pointer-events-auto">
        <SelectionToolbar
          count={sel.length}
          noun="correo"
          onClear={() => setSelected(new Set())}
          actions={[
            { label: "Archivar", icon: <Archive size={15} />, onClick: () => run(sel, "archive") },
            { label: anyUnread ? "Leído" : "No leído", icon: anyUnread ? <MailOpen size={15} /> : <Mail size={15} />, onClick: () => run(sel, anyUnread ? "read" : "unread") },
            { label: "Destacar", icon: <Star size={15} />, onClick: () => run(sel, "star") },
            { label: "Spam", icon: <OctagonAlert size={15} />, onClick: () => run(sel, "spam") },
            { label: "Eliminar", icon: <Trash2 size={15} />, destructive: true, onClick: () => setTrash(sel) },
          ]}
        />
      </div>
    </div>
  );
}

function ToolBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} title={label} aria-label={label} className="rounded-full p-2 text-muted-foreground hover:bg-accent hover:text-foreground [&_svg]:size-4">
      {children}
    </button>
  );
}
