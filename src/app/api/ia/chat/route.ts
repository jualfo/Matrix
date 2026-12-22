import { NextResponse, type NextRequest } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { getSession } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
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

  const t0 = Date.now();
  const history = await d.select().from(schema.aiMessages).where(eq(schema.aiMessages.conversationId, conv.id)).orderBy(asc(schema.aiMessages.createdAt));
  await d.insert(schema.aiMessages).values({ id: newId(), conversationId: conv.id, role: "user", content: body.message });
  const system = await systemPrompt({ useContext: body.useContext, projectId: conv.projectId, billing: can(s.user.role, "billing.view") });
  const prompt = transcript(
    history.filter((m) => !m.error).map((m) => ({ role: m.role, content: m.content })),
    body.message,
  );

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (o: unknown) => controller.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      send({ type: "conversation", id: conv.id });
      // El proceso, paso a paso (se muestra con el bloque Agent run de Arc).
      const LABEL = { claude: "Claude", codex: "ChatGPT", gemini: "Gemini" } as const;
      const step = (o: Record<string, unknown>) => send({ type: "step", step: o });
      const ctxParts = [body.useContext && "estado de Matrix", conv.projectId && "el proyecto", history.length && `${history.length} mensajes anteriores`].filter(Boolean).join(", ");
      step({ id: "context", mark: "read", verb: "Reuniendo", doneVerb: "Reunió", target: ctxParts || "tu mensaje", status: "done", ms: Date.now() - t0 });
      let phaseAt = Date.now();
      step({ id: "connect", mark: "terminal", verb: "Abriendo", doneVerb: "Abrió", target: `${LABEL[body.provider]}${body.model ? ` · ${body.model}` : ""} con tu plan`, status: "running" });
      let thinking = "";
      let stage: "connect" | "think" | "write" = "connect";
      const finish = (id: string, extra: Record<string, unknown> = {}) => step({ id, status: "done", ms: Date.now() - phaseAt, ...extra });
      let text = "";
      try {
        for await (const ev of runAi(body.provider, { prompt, system, model: body.model })) {
          if (ev.type === "phase") {
            if (ev.phase === "started" && ev.model) step({ id: "connect", target: `${LABEL[body.provider]} · ${ev.model} con tu plan` });
            if (ev.phase === "thinking") {
              if (stage === "connect") {
                finish("connect");
                phaseAt = Date.now();
                stage = "think";
                step({ id: "think", mark: "think", verb: "Pensando", doneVerb: "Pensó", status: "running" });
              }
              if (ev.text) {
                thinking = (thinking + ev.text).slice(-4000);
                step({ id: "think", text: thinking });
              }
            }
            if (ev.phase === "writing" && stage !== "write") {
              finish(stage === "connect" ? "connect" : "think");
              phaseAt = Date.now();
              stage = "write";
              step({ id: "write", mark: "edit", verb: "Escribiendo", doneVerb: "Escribió", target: "la respuesta", status: "running" });
            }
            continue;
          }
          if (ev.type === "delta") {
            if (stage !== "write") {
              finish(stage === "connect" ? "connect" : "think");
              phaseAt = Date.now();
              stage = "write";
              step({ id: "write", mark: "edit", verb: "Escribiendo", doneVerb: "Escribió", target: "la respuesta", status: "running" });
            }
            text += ev.text;
            send(ev);
          } else if (ev.type === "done") {
            const words = (ev.text || text).split(/\s+/).filter(Boolean).length;
            if (stage !== "write") finish(stage === "connect" ? "connect" : "think");
            else finish("write", { doneTarget: `${words.toLocaleString("es-DO")} palabras` });
            step({
              id: "save",
              mark: "review",
              verb: "Guardando",
              doneVerb: "Guardó",
              target: "en la conversación",
              doneTarget: [ev.usage.inputTokens != null && `${ev.usage.inputTokens.toLocaleString("es-DO")} → ${(ev.usage.outputTokens ?? 0).toLocaleString("es-DO")} tokens`, ev.usage.costUsd ? `equivale a US$${ev.usage.costUsd.toFixed(3)}` : null].filter(Boolean).join(" · ") || "en la conversación",
              status: "done",
              ms: 0,
            });
            const assistantId = newId();
            await d.insert(schema.aiMessages).values({
              id: assistantId,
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
            send({ type: "done", usage: ev.usage, model: ev.model, id: assistantId });
          } else {
            step({ id: stage === "connect" ? "connect" : stage === "think" ? "think" : "write", status: "rejected", reason: ev.message.slice(0, 200) });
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
