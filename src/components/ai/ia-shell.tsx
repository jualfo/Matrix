import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { BarChart3, BookText, History, MessageSquarePlus, Pin, PlugZap } from "lucide-react";
import { db, schema } from "@/db";
import { PROVIDERS } from "@/lib/ai/runner";
import { cn } from "@/lib/utils";

export async function IaShell({ userId, currentId, children }: { userId: string; currentId?: string; children: React.ReactNode }) {
  const convs = await db()
    .select({ id: schema.aiConversations.id, title: schema.aiConversations.title, provider: schema.aiConversations.provider, pinned: schema.aiConversations.pinned, projectId: schema.aiConversations.projectId })
    .from(schema.aiConversations)
    .where(and(eq(schema.aiConversations.userId, userId)))
    .orderBy(desc(schema.aiConversations.pinned), desc(schema.aiConversations.updatedAt))
    .limit(80);
  const link = "flex h-8 items-center gap-3 rounded-lg px-3 text-[13px] text-muted-foreground hover:bg-accent hover:text-foreground";
  return (
    <div className="flex h-full min-h-0">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-sidebar/40 p-2 md:flex">
        <Link href="/ia" className="mb-2 flex h-10 items-center gap-2 rounded-xl bg-brand/15 px-3 text-sm font-medium text-brand hover:bg-brand/25">
          <MessageSquarePlus className="size-4" /> Nueva conversación
        </Link>
        <nav className="grid gap-0.5">
          <Link href="/ia/historial" className={link}>
            <History className="size-4" /> Historial
          </Link>
          <Link href="/ia/prompts" className={link}>
            <BookText className="size-4" /> Prompts
          </Link>
          <Link href="/ia/uso" className={link}>
            <BarChart3 className="size-4" /> Uso
          </Link>
          <Link href="/ia/conexiones" className={link}>
            <PlugZap className="size-4" /> Conexiones
          </Link>
        </nav>
        <p className="mt-4 px-3 pb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Conversaciones</p>
        <nav className="grid flex-1 content-start gap-0.5 overflow-y-auto">
          {convs.map((c) => (
            <Link key={c.id} href={`/ia/${c.id}`} className={cn(link, "pr-2", currentId === c.id && "bg-accent text-foreground")}>
              <span className="size-1.5 shrink-0 rounded-full" style={{ background: PROVIDERS[c.provider].color }} />
              <span className="flex-1 truncate">{c.title}</span>
              {c.pinned && <Pin className="size-3 shrink-0" />}
            </Link>
          ))}
          {!convs.length && <p className="px-3 text-xs text-muted-foreground">Aún no hay conversaciones.</p>}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
