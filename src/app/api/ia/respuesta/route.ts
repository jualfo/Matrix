import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { mailAccount, providerFor, splitMailId } from "@/lib/mail";
import { firstConnected } from "@/lib/ai/oneshot";
import { runAi } from "@/lib/ai/runner";
import { REPLY_SYSTEM, replyInput, replyPrompt } from "@/lib/ai/reply";

export const maxDuration = 300;

const plain = (html: string) =>
  html
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, "")
    .replace(/<(br|\/p|\/div|\/tr|\/li)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** Borrador de respuesta a un correo, en streaming (NDJSON). No envía ni guarda nada. */
export async function POST(req: NextRequest) {
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const parsed = replyInput.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Datos no válidos" }, { status: 400 });
  const provider = firstConnected();
  if (!provider) return NextResponse.json({ error: "No hay ninguna IA conectada. Conéctala en IA 360 › Conexiones." }, { status: 409 });

  let mail;
  try {
    const { accountId, providerId } = splitMailId(parsed.data.mailId);
    const p = providerFor(await mailAccount(s.user.id, accountId));
    try {
      mail = await p.get(providerId);
    } finally {
      await p.close?.();
    }
  } catch {
    return NextResponse.json({ error: "No se pudo leer el correo." }, { status: 404 });
  }

  const prompt = replyPrompt(
    parsed.data,
    { from: `${mail.from.name} <${mail.from.address}>`, to: mail.to, subject: mail.subject, text: mail.text?.trim() || plain(mail.html ?? "") },
    s.user.name,
  );
  const stop = new AbortController();
  if (req.signal.aborted) stop.abort();
  else req.signal.addEventListener("abort", () => stop.abort(), { once: true });
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (o: unknown) => {
        if (!stop.signal.aborted) controller.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      };
      try {
        let text = "";
        for await (const ev of runAi(provider, { prompt, system: REPLY_SYSTEM, signal: stop.signal })) {
          if (ev.type === "delta") {
            text += ev.text;
            send(ev);
          } else if (ev.type === "error") send(ev);
          // Codex no emite texto parcial: llega entero al final.
          else if (ev.type === "done" && !text && ev.text) send({ type: "delta", text: ev.text });
        }
      } catch (err) {
        send({ type: "error", message: err instanceof Error ? err.message : "Error" });
      }
      if (!stop.signal.aborted) controller.close();
    },
    cancel() {
      stop.abort();
    },
  });
  return new NextResponse(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}
