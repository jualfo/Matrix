import { DeleteForm } from "@/components/ui/confirm-delete";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { Pin, Trash2 } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { chatData } from "@/lib/ai/page-data";
import { deleteConversation, togglePin } from "@/lib/actions/ai";
import { IaShell } from "@/components/ai/ia-shell";
import { Chat } from "@/components/ai/chat";
import { Button } from "@/components/ui/button";

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireUser();
  const id = (await params).id;
  const [conv] = await db()
    .select()
    .from(schema.aiConversations)
    .where(and(eq(schema.aiConversations.id, id), eq(schema.aiConversations.userId, user.id)))
    .limit(1);
  if (!conv) notFound();
  // Abrirla la da por leída (sin moverla en la lista).
  if (conv.unread) await db().update(schema.aiConversations).set({ unread: false, updatedAt: conv.updatedAt }).where(eq(schema.aiConversations.id, id));
  const [messages, data, project] = await Promise.all([
    db().select().from(schema.aiMessages).where(eq(schema.aiMessages.conversationId, id)).orderBy(asc(schema.aiMessages.createdAt)),
    chatData(user.id),
    conv.projectId ? db().select().from(schema.projects).where(eq(schema.projects.id, conv.projectId)).limit(1) : Promise.resolve([]),
  ]);
  return (
    <IaShell userId={user.id} currentId={id}>
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
        <p className="min-w-0 flex-1 truncate text-sm font-medium">{conv.title}</p>
        <form action={togglePin}>
          <input type="hidden" name="id" value={id} />
          <Button size="icon-sm" variant="ghost" aria-label={conv.pinned ? "Desfijar" : "Fijar"}>
            <Pin className={conv.pinned ? "fill-current" : ""} />
          </Button>
        </form>
        <DeleteForm title="Eliminar conversación" action={deleteConversation}>
          <input type="hidden" name="id" value={id} />
          <Button size="icon-sm" variant="ghost" aria-label="Borrar conversación" className="hover:text-destructive">
            <Trash2 />
          </Button>
        </DeleteForm>
      </div>
      <Chat
        key={id}
        conversationId={id}
        initial={messages.map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          provider: m.provider,
          model: m.model,
          error: m.error,
          rating: m.rating,
          meta:
            m.role === "assistant" && !m.error
              ? [m.model, m.outputTokens != null ? `${(m.inputTokens ?? 0).toLocaleString()} → ${m.outputTokens.toLocaleString()} tokens` : null, m.durationMs ? `${(m.durationMs / 1000).toFixed(1)} s` : null]
                  .filter(Boolean)
                  .join(" · ")
              : undefined,
        }))}
        providers={data.providers}
        prompts={data.prompts}
        projects={data.projects}
        defaults={{ provider: conv.provider, model: conv.model ?? "", useContext: conv.useContext }}
        projectId={conv.projectId}
        projectName={project[0]?.name}
      />
    </IaShell>
  );
}
