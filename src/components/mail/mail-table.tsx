"use client";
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
  messages,
  accounts,
  back,
  total,
  from,
  next,
  prev,
  showCategory,
}: {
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
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [optimistic, setOptimistic] = useState<Record<string, Partial<MailSummary> & { gone?: boolean }>>({});

  const rows = messages.map((m) => ({ ...m, ...optimistic[m.id] })).filter((m) => !m.gone);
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
    <div className="overflow-hidden rounded-2xl border border-border bg-card/40">
      <div className="flex h-12 items-center gap-1 border-b border-border px-3">
        <input
          type="checkbox"
          aria-label="Seleccionar todo"
          checked={all}
          onChange={() => setSelected(all ? new Set() : new Set(rows.map((m) => m.id)))}
          className="mx-2 size-4 accent-sky-500"
        />
        {sel.length === 0 ? (
          <ToolBtn label="Actualizar" onClick={() => start(() => router.refresh())}>
            {pending ? <Loader2 className="animate-spin" /> : <RotateCw />}
          </ToolBtn>
        ) : (
          <>
            <ToolBtn label="Archivar" onClick={() => run(sel, "archive")}>
              <Archive />
            </ToolBtn>
            <ToolBtn label="Marcar como spam" onClick={() => run(sel, "spam")}>
              <OctagonAlert />
            </ToolBtn>
            <ToolBtn label="Eliminar" onClick={() => run(sel, "trash")}>
              <Trash2 />
            </ToolBtn>
            <span className="mx-1 h-5 w-px bg-border" />
            <ToolBtn label={anyUnread ? "Marcar como leído" : "Marcar como no leído"} onClick={() => run(sel, anyUnread ? "read" : "unread")}>
              {anyUnread ? <MailOpen /> : <Mail />}
            </ToolBtn>
            <ToolBtn label="Destacar" onClick={() => run(sel, "star")}>
              <Star />
            </ToolBtn>
            <span className="ml-2 hidden text-xs text-muted-foreground sm:inline">{sel.length} seleccionados</span>
          </>
        )}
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
        <ul>
          {rows.map((m) => {
            const acc = accounts[m.accountId];
            const isSel = selected.has(m.id);
            const href = `/correo/${encodeURIComponent(m.id)}?back=${encodeURIComponent(back)}`;
            return (
              <li
                key={m.id}
                className={cn(
                  "group relative flex items-center gap-1 border-b border-border/60 py-2 pl-1 pr-3 text-[13px] transition-colors md:h-11 md:py-0 md:hover:z-10 md:hover:shadow-[inset_1px_0_0_var(--border),inset_-1px_0_0_var(--border),0_1px_3px_rgba(0,0,0,.35)]",
                  m.unread ? "bg-card" : "bg-muted/25",
                  isSel && "bg-sky-500/15",
                )}
              >
                <span className="w-1 shrink-0 self-stretch rounded-r" style={{ background: acc?.color ?? "transparent" }} title={acc?.email} />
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
                  className="mx-2 hidden size-4 shrink-0 accent-sky-500 md:block"
                />
                <button onClick={() => run([m.id], m.starred ? "unstar" : "star")} aria-label="Destacar" className="order-last self-start rounded-full p-1.5 hover:bg-accent md:order-none md:self-auto">
                  <Star className={cn("size-4", m.starred ? "fill-amber-400 text-amber-400" : "text-muted-foreground")} />
                </button>
                <span className="hidden p-1.5 md:inline" aria-label={m.important ? "Importante" : undefined}>
                  <ChevronsRight className={cn("size-4", m.important ? "text-amber-400" : "text-muted-foreground/40")} />
                </span>
                {/* Móvil: dos líneas como la app de Gmail */}
                <Link href={href} className="ml-2 grid min-w-0 flex-1 gap-0.5 md:hidden">
                  <span className="flex items-baseline gap-2">
                    <span className={cn("min-w-0 flex-1 truncate text-sm", m.unread ? "font-bold" : "text-muted-foreground")}>{m.from.name || m.from.address}</span>
                    <span className={cn("flex shrink-0 items-center gap-1 text-[11px]", m.unread ? "font-bold" : "text-muted-foreground")}>
                      {m.hasAttachments && <Paperclip className="size-3" />}
                      {when(m.date)}
                    </span>
                  </span>
                  <span className={cn("truncate", m.unread && "font-semibold")}>{m.subject || "(sin asunto)"}</span>
                  {m.snippet && <span className="line-clamp-1 text-xs text-muted-foreground">{m.snippet}</span>}
                </Link>
                <Link href={href} className="hidden min-w-0 flex-1 items-center gap-3 md:flex">
                  <span className={cn("w-44 shrink-0 truncate", m.unread ? "font-bold" : "text-muted-foreground")}>{m.from.name || m.from.address}</span>
                  <span className="flex min-w-0 flex-1 items-center gap-1.5 truncate">
                    {showCategory && m.category && m.category !== "primary" && (
                      <span className="shrink-0 rounded px-1.5 py-px text-[11px]" style={{ background: `${TAB_META[m.category].color}26`, color: TAB_META[m.category].color }}>
                        {TAB_META[m.category].label}
                      </span>
                    )}
                    {m.labels?.slice(0, 2).map((l) => (
                      <span key={l} className="shrink-0 rounded bg-muted px-1.5 py-px text-[11px] text-muted-foreground">
                        {l}
                      </span>
                    ))}
                    <span className={cn("truncate", m.unread && "font-bold")}>{m.subject}</span>
                    {m.snippet && <span className="truncate text-muted-foreground">- {m.snippet}</span>}
                  </span>
                </Link>
                <span className={cn("hidden shrink-0 items-center gap-1.5 pl-2 text-xs md:flex md:group-hover:hidden", m.unread ? "font-bold" : "text-muted-foreground")}>
                  {m.hasAttachments && <Paperclip className="size-3.5" />}
                  {when(m.date)}
                </span>
                <span className="hidden shrink-0 items-center gap-0.5 md:group-hover:flex">
                  <ToolBtn label="Archivar" onClick={() => run([m.id], "archive")}>
                    <Archive />
                  </ToolBtn>
                  <ToolBtn label="Eliminar" onClick={() => run([m.id], "trash")}>
                    <Trash2 />
                  </ToolBtn>
                  <ToolBtn label={m.unread ? "Marcar como leído" : "Marcar como no leído"} onClick={() => run([m.id], m.unread ? "read" : "unread")}>
                    {m.unread ? <MailOpen /> : <Mail />}
                  </ToolBtn>
                </span>
              </li>
            );
          })}
        </ul>
      )}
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
