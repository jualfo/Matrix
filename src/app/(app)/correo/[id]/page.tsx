import Link from "next/link";
import { ArrowLeft, Download, Forward, Reply, ReplyAll } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { MailShell } from "@/components/mail/mail-shell";
import { unifiedCounts } from "@/lib/mail";
import { mailAccount, mailAccountsFor, providerFor, splitMailId } from "@/lib/mail";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MailBody } from "@/components/mail/mail-body";
import { MailActions } from "@/components/mail/mail-actions";

export const metadata = { title: "Correo" };

export default async function MailMessagePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ back?: string }> }) {
  const { user } = await requireUser();
  const id = decodeURIComponent((await params).id);
  const { back: rawBack } = await searchParams;
  const back = rawBack?.startsWith("/correo") || rawBack?.startsWith("/proyectos/") ? rawBack : "/correo";
  const { accountId, providerId } = splitMailId(id);
  const acc = await mailAccount(user.id, accountId);
  const p = providerFor(acc);
  let m;
  try {
    m = await p.get(providerId);
    if (m.unread) await p.setFlags(providerId, { read: true }).catch(() => {});
  } finally {
    await p.close?.();
  }
  const all = await mailAccountsFor(user.id);
  const counts = await unifiedCounts(all);
  const reply = new URLSearchParams({ reply: id });
  const date = new Date(m.date).toLocaleString("es-DO", { dateStyle: "full", timeStyle: "short", timeZone: "America/Santo_Domingo" });

  return (
    <MailShell accounts={all} counts={counts}>
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link href={back}>
            <ArrowLeft /> Volver
          </Link>
        </Button>
        <div className="ml-auto">
          <MailActions id={id} starred={m.starred} back={back} />
        </div>
      </div>
      <div className="grid gap-1">
        <h1 className="text-lg font-semibold">{m.subject}</h1>
        <p className="text-[13px]">
          <span className="font-medium">{m.from.name}</span> <span className="text-muted-foreground">&lt;{m.from.address}&gt;</span>
        </p>
        <p className="text-xs text-muted-foreground">
          Para {m.to}
          {m.cc && ` · CC ${m.cc}`} · {date} · en <span style={{ color: acc.color }}>{acc.email}</span>
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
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
      {m.attachments.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {m.attachments.map((a) => (
            <a
              key={a.id}
              href={`/api/correo/adjunto?${new URLSearchParams({ id, att: a.id })}`}
              className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-xs hover:bg-accent"
            >
              <Download className="size-3.5" /> {a.filename}
              <span className="text-muted-foreground">{Math.max(1, Math.round(a.size / 1024))} KB</span>
            </a>
          ))}
        </div>
      )}
      <Card className="p-1">
        <MailBody html={m.html} text={m.text} />
      </Card>
    </div>
    </MailShell>
  );
}
