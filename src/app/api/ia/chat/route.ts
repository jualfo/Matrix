import { NextResponse, type NextRequest } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { getSession } from "@/lib/auth";
import { AI_PROVIDERS } from "@/db/schema";
import { newId } from "@/lib/crypto";
import { runAi } from "@/lib/ai/runner";
import { systemPrompt, transcript } from "@/lib/ai/context";

export const maxDuration = 300;

const input = z.object({
  conversationId: z.string().optional(),
  message: z.string().trim().min(1).max(40_000),
  provider: z.enum(AI_PROVIDERS),
  model: z.string().max(80).optional().nullable(),
  projectId: z.string().optional().nullable(),
  useContext: z.boolean().default(true),
});

/** Envía un mensaje y devuelve la respuesta en streaming (NDJSON). */
export async function POST(req: NextRequest) {
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt) return new NextResponse("No autorizado", { status: 401 });
  const parsed = input.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Datos no válidos" }, { status: 400 });
  const body = parsed.data;
  const d = db();

  let conv;
  if (body.conversationId) {
    [conv] = await d
      .select()
      .from(schema.aiConversations)
      .where(and(eq(schema.aiConversations.id, body.conversationId), eq(schema.aiConversations.userId, s.user.id)))
      .limit(1);
    if (!conv) return NextResponse.json({ error: "Conversación no encontrada" }, { status: 404 });
    await d
      .update(schema.aiConversations)
      .set({ provider: body.provider, model: body.model || null, useContext: body.useContext })
      .where(eq(schema.aiConversations.id, conv.id));
  } else {
    const id = newId();
    await d.insert(schema.aiConversations).values({
      id,
      userId: s.user.id,
      title: body.message.split("\n")[0].slice(0, 80),
      provider: body.provider,
      model: body.model || null,
      projectId: body.projectId || null,
      useContext: body.useContext,
    });
    [conv] = await d.select().from(schema.aiConversations).where(eq(schema.aiConversations.id, id)).limit(1);
  }

  const history = await d.select().from(schema.aiMessages).where(eq(schema.aiMessages.conversationId, conv.id)).orderBy(asc(schema.aiMessages.createdAt));
  await d.insert(schema.aiMessages).values({ id: newId(), conversationId: conv.id, role: "user", content: body.message });
  const system = await systemPrompt({ useContext: body.useContext, projectId: conv.projectId });
  const prompt = transcript(
    history.filter((m) => !m.error).map((m) => ({ role: m.role, content: m.content })),
    body.message,
  );

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (o: unknown) => controller.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      send({ type: "conversation", id: conv.id });
      let text = "";
      try {
        for await (const ev of runAi(body.provider, { prompt, system, model: body.model })) {
          if (ev.type === "delta") {
            text += ev.text;
            send(ev);
          } else if (ev.type === "done") {
            await d.insert(schema.aiMessages).values({
              id: newId(),
              conversationId: conv.id,
              role: "assistant",
              content: ev.text || text,
              provider: body.provider,
              model: ev.model ?? body.model ?? null,
              inputTokens: ev.usage.inputTokens ?? null,
              outputTokens: ev.usage.outputTokens ?? null,
              costUsd: ev.usage.costUsd ?? null,
              durationMs: ev.usage.durationMs,
            });
            send({ type: "done", usage: ev.usage, model: ev.model });
          } else {
            await d.insert(schema.aiMessages).values({
              id: newId(),
              conversationId: conv.id,
              role: "assistant",
              content: text || "",
              provider: body.provider,
              model: body.model ?? null,
              error: ev.message.slice(0, 500),
            });
            send(ev);
          }
        }
      } catch (err) {
        send({ type: "error", message: err instanceof Error ? err.message : "Error" });
      }
      await d.update(schema.aiConversations).set({ updatedAt: new Date() }).where(eq(schema.aiConversations.id, conv.id));
      controller.close();
    },
  });
  return new NextResponse(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}
