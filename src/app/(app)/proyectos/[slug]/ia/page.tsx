import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { MessageSquarePlus } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getProjectBySlug } from "@/lib/queries";
import { PROVIDERS } from "@/lib/ai/runner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { timeAgo } from "@/lib/utils";

export default async function ProjectAi({ params }: { params: Promise<{ slug: string }> }) {
  const { user } = await requireUser();
  const p = await getProjectBySlug((await params).slug);
  const convs = await db()
    .select()
    .from(schema.aiConversations)
    .where(and(eq(schema.aiConversations.userId, user.id), eq(schema.aiConversations.projectId, p.id)))
    .orderBy(desc(schema.aiConversations.updatedAt));
  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-2">
        <p className="text-sm text-muted-foreground">La IA recibe las tareas, hitos y actividad de este proyecto como contexto.</p>
        <Button asChild className="ml-auto">
          <Link href={`/ia?proyecto=${p.id}`}>
            <MessageSquarePlus /> Nuevo chat
          </Link>
        </Button>
      </div>
      <Card className="divide-y divide-border">
        {convs.map((c) => (
          <Link key={c.id} href={`/ia/${c.id}`} className="flex items-center gap-3 p-3 text-[13px] hover:bg-accent/40">
            <span className="size-2 rounded-full" style={{ background: PROVIDERS[c.provider].color }} />
            <span className="flex-1 truncate">{c.title}</span>
            <span className="text-xs text-muted-foreground">{timeAgo(c.updatedAt)}</span>
          </Link>
        ))}
        {!convs.length && <p className="p-6 text-center text-sm text-muted-foreground">Aún no hay conversaciones de este proyecto.</p>}
      </Card>
    </div>
  );
}
