import Link from "next/link";
import { ArrowLeft, Forward, Reply, ReplyAll } from "lucide-react";
import { mailAccount, providerFor, splitMailId } from "@/lib/mail";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MailBody } from "@/components/mail/mail-body";
import { MailActions } from "@/components/mail/mail-actions";

import { firstConnected } from "@/lib/ai/oneshot";
import { PROVIDERS } from "@/lib/ai/runner";
import { AiReply } from "./ai-reply";
import { Attachments } from "./attachments";

export async function MailReader({ id, userId, back }: { id: string; userId: string; back: string }) {
  const { accountId, providerId } = splitMailId(id);
  const acc = await mailAccount(userId, accountId);
  const p = providerFor(acc);
  let m;
  try {
    m = await p.get(providerId, true);
  } catch {
    return <p role="alert">No se pudo abrir el correo. <Link href={back} className="underline">Volver a la bandeja</Link></p>;
  } finally {
    await p.close?.();
  }
  const reply = new URLSearchParams({ reply: id });
  const ai = firstConnected();
  const date = new Date(m.date).toLocaleString("es-DO", { dateStyle: "full", timeStyle: "short", timeZone: "America/Santo_Domingo" });

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link href={back}>
            <ArrowLeft /> Volver
          </Link>
        </Button>
        <div className="ml-auto min-w-0">
          <MailActions key={id} unread={m.unread} id={id} starred={m.starred} back={back} />
        </div>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-1 rounded-xl border bg-muted/20 p-3">
        <h1 className="text-lg font-semibold">{m.subject}</h1>
        <p className="text-[13px]">
          <span className="font-medium">{m.from.name}</span> <span className="text-muted-foreground">&lt;{m.from.address}&gt;</span>
        </p>
        <p className="text-xs text-muted-foreground">
          Para {m.to}
          {m.cc && ` · CC ${m.cc}`} · {date} · en <span style={{ color: acc.color }}>{acc.email}</span>
        </p>
      </div>
      <div className="flex flex-wrap gap-2 rounded-xl bg-muted/40 p-1.5">
        <Button asChild size="sm">
          <Link href={`/correo/redactar?${reply}`}>
            <Reply /> Responder
          </Link>
        </Button>
        <Button asChild size="sm" variant="outline">
          <Link href={`/correo/redactar?${new URLSearchParams({ reply: id, todos: "1" })}`}>
            <ReplyAll /> Responder a todos
          </Link>
        </Button>
        <Button asChild size="sm" variant="outline">
          <Link href={`/correo/redactar?${new URLSearchParams({ reenviar: id })}`}>
            <Forward /> Reenviar
          </Link>
        </Button>
      </div>
      {m.attachments.length > 0 && <Attachments id={id} files={m.attachments} />}
      <Card className="p-1">
        <MailBody html={m.html} text={m.text} />
      </Card>
      {ai && (
        <AiReply
          key={id}
          mailId={id}
          model={PROVIDERS[ai].label}
          message={{ from: { name: m.from.name || m.from.address, email: m.from.address }, subject: m.subject, body: "", receivedAt: date }}
        />
      )}
    </div>
  );
}
