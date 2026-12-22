import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { Maximize2 } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { chatData } from "@/lib/ai/page-data";
import { PROVIDERS } from "@/lib/ai/runner";
import { Chat } from "@/components/ai/chat";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireUser();
  const [c] = await db()
    .select({ title: schema.aiConversations.title })
    .from(schema.aiConversations)
    .where(and(eq(schema.aiConversations.id, (await params).id), eq(schema.aiConversations.userId, user.id)))
    .limit(1);
  return { title: c?.title ?? "Conversación" };
}

/** La conversación sola, sin el resto de Matrix: es lo que abre «Mover a una ventana nueva». */
export default async function ChatWindow({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireUser();
  const id = (await params).id;
  const [conv] = await db()
    .select()
    .from(schema.aiConversations)
    .where(and(eq(schema.aiConversations.id, id), eq(schema.aiConversations.userId, user.id)))
    .limit(1);
  if (!conv) notFound();
  if (conv.unread) await db().update(schema.aiConversations).set({ unread: false, updatedAt: conv.updatedAt }).where(eq(schema.aiConversations.id, id));
  const [messages, data, project] = await Promise.all([
    db().select().from(schema.aiMessages).where(eq(schema.aiMessages.conversationId, id)).orderBy(asc(schema.aiMessages.createdAt)),
    chatData(user.id),
    conv.projectId ? db().select().from(schema.projects).where(eq(schema.projects.id, conv.projectId)).limit(1) : Promise.resolve([]),
  ]);
  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-3">
        <span className="size-2 shrink-0 rounded-full" style={{ background: PROVIDERS[conv.provider].color }} />
        <p className="min-w-0 flex-1 truncate text-sm font-medium">{conv.title}</p>
        <Link href={`/ia/${id}`} target="matrix-main" className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground" title="Abrir en Matrix" aria-label="Abrir en Matrix">
          <Maximize2 className="size-3.5" />
        </Link>
      </header>
      <div className="flex min-h-0 flex-1 flex-col">
        <Chat
          key={id}
          conversationId={id}
          initial={messages.map((m) => ({ id: m.id, role: m.role, content: m.content, provider: m.provider, model: m.model, error: m.error, meta: m.role === "assistant" && !m.error ? (m.model ?? undefined) : undefined }))}
          providers={data.providers}
          prompts={data.prompts}
        projects={data.projects}
          defaults={{ provider: conv.provider, model: conv.model ?? "", useContext: conv.useContext }}
          projectId={conv.projectId}
          projectName={project[0]?.name}
        />
      </div>
    </div>
  );
}
