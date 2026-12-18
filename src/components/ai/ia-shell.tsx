import Link from "next/link";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { BarChart3, BookText, History, MessageSquarePlus, PlugZap } from "lucide-react";
import { ConversationList } from "./conversation-list";
import { db, schema } from "@/db";
import { PROVIDERS } from "@/lib/ai/runner";

export async function IaShell({ userId, currentId, children }: { userId: string; currentId?: string; children: React.ReactNode }) {
  const convs = await db()
    .select({ id: schema.aiConversations.id, title: schema.aiConversations.title, provider: schema.aiConversations.provider, pinned: schema.aiConversations.pinned, projectId: schema.aiConversations.projectId, unread: schema.aiConversations.unread, section: schema.aiConversations.section, archivedAt: schema.aiConversations.archivedAt })
    .from(schema.aiConversations)
    .where(and(eq(schema.aiConversations.userId, userId)))
    .orderBy(desc(schema.aiConversations.pinned), desc(schema.aiConversations.updatedAt))
    .limit(200);
  const projects = await db().select({ id: schema.projects.id, name: schema.projects.name, color: schema.projects.color }).from(schema.projects).where(inArray(schema.projects.status, ["active", "paused"])).orderBy(asc(schema.projects.name));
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
        <div className="mt-3 flex min-h-0 flex-1 flex-col">
          <ConversationList
            currentId={currentId}
            projects={projects}
            items={convs.map((c) => ({ id: c.id, title: c.title, color: PROVIDERS[c.provider].color, pinned: c.pinned, unread: c.unread, section: c.section, projectId: c.projectId, archived: !!c.archivedAt }))}
          />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
