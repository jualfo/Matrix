import Link from "next/link";
import { MessagesSquare } from "lucide-react";
import type { MailSummary } from "@/lib/mail/types";

export function ThreadNav({ rows, selected, back }: { rows: MailSummary[]; selected: MailSummary; back: string }) {
  const thread = rows.filter(m => selected.threadId && m.threadId === selected.threadId && m.accountId === selected.accountId);
  if (thread.length < 2) return null;
  return <details className="mb-3 rounded-xl border bg-muted/30 text-sm">
    <summary className="cursor-pointer p-3"><MessagesSquare className="mr-2 inline size-4" />Conversación · {thread.length} en esta página</summary>
    <nav aria-label="Mensajes de la conversación" className="grid min-w-0 grid-cols-1 gap-1 px-2 pb-2">
      {thread.map(m => <Link key={m.id} prefetch={false} aria-current={m.id === selected.id ? "page" : undefined}
        href={back + (back.includes("?") ? "&" : "?") + new URLSearchParams({ leer: m.id })}
        className="grid min-w-0 grid-cols-1 gap-1 rounded-lg p-2 hover:bg-accent aria-current:bg-card aria-current:ring-1 aria-current:ring-border">
        <span className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate font-medium">{m.from.name || m.from.address}</span>
        <time className="text-xs text-muted-foreground">{new Date(m.date).toLocaleString("es-DO",{dateStyle:"short",timeStyle:"short",timeZone:"America/Santo_Domingo"})}</time></span>
        <span className="truncate text-xs text-muted-foreground">{m.snippet || m.subject}</span>
      </Link>)}
    </nav>
  </details>;
}
