import Link from "next/link";
import { Paperclip, Star } from "lucide-react";
import type { MailSummary } from "@/lib/mail/types";
import { cn } from "@/lib/utils";

function when(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  return sameDay
    ? d.toLocaleTimeString("es-DO", { hour: "numeric", minute: "2-digit", timeZone: "America/Santo_Domingo" })
    : d.toLocaleDateString("es-DO", { day: "numeric", month: "short", timeZone: "America/Santo_Domingo" });
}

export function MailList({
  messages,
  accounts,
  back,
}: {
  messages: MailSummary[];
  accounts: Record<string, { email: string; color: string }>;
  back: string;
}) {
  return (
    <ul className="divide-y divide-border">
      {messages.map((m) => {
        const acc = accounts[m.accountId];
        return (
          <li key={m.id}>
            <Link
              href={`/correo/${encodeURIComponent(m.id)}?back=${encodeURIComponent(back)}`}
              className={cn("grid grid-cols-[auto_minmax(0,12rem)_1fr_auto] items-center gap-3 px-3 py-2.5 hover:bg-accent/40", m.unread && "bg-accent/20")}
            >
              <span className="h-6 w-1 rounded-full" style={{ background: acc?.color ?? "var(--border)" }} title={acc?.email} />
              <span className={cn("truncate text-[13px]", m.unread ? "font-semibold" : "text-muted-foreground")}>{m.from.name || m.from.address}</span>
              <span className="min-w-0 truncate text-[13px]">
                <span className={m.unread ? "font-medium" : ""}>{m.subject}</span>
                {m.snippet && <span className="text-muted-foreground"> — {m.snippet}</span>}
              </span>
              <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                {m.hasAttachments && <Paperclip className="size-3" />}
                {m.starred && <Star className="size-3 fill-warning text-warning" />}
                {when(m.date)}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
