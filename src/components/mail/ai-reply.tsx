"use client";
import { useRouter } from "next/navigation";
import { ReplyDraft, type ReplyDraftMessage, type ReplyDraftRequest } from "@/components/arc/reply-draft/reply-draft";
import { REPLY_INTENTS, replyHandoffKey } from "@/lib/ai/reply";

async function* ask(mailId: string, r: ReplyDraftRequest): AsyncGenerator<string> {
  const res = await fetch("/api/ia/respuesta", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mailId, tone: r.tone, length: r.length, intent: r.suggestion?.id, mode: r.mode, previous: r.mode === "rewrite" ? r.previous?.slice(0, 12_000) : undefined }),
    signal: r.signal,
  });
  if (!res.ok || !res.body) throw new Error((await res.json().catch(() => null))?.error ?? "No se pudo contactar con la IA.");
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  while (true) {
    const { done, value } = await reader.read();
    buf += value ?? "";
    const lines = buf.split("\n");
    buf = done ? "" : lines.pop()!;
    for (const line of lines) {
      if (!line.trim()) continue;
      const ev = JSON.parse(line) as { type: string; text?: string; message?: string };
      if (ev.type === "error") throw new Error(ev.message);
      if (ev.type === "delta" && ev.text) yield ev.text;
    }
    if (done) return;
  }
}

/** Borrador con IA debajo del correo abierto. Solo lee el correo cuando se le pide y nunca envía nada. */
export function AiReply({ mailId, message, model }: { mailId: string; message: ReplyDraftMessage; model: string }) {
  const router = useRouter();
  return (
    <ReplyDraft
      message={message}
      model={{ name: model }}
      suggestions={REPLY_INTENTS}
      generate={(r) => ask(mailId, r)}
      onInsert={(text) => {
        try {
          sessionStorage.setItem(replyHandoffKey(mailId), text);
        } catch {
          throw new Error("El navegador no permite pasar el borrador. Cópialo a mano.");
        }
        router.push(`/correo/redactar?${new URLSearchParams({ reply: mailId })}`);
      }}
    />
  );
}
