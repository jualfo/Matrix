import { readDraft } from "@/lib/mail/drafts";
import { createHash } from "node:crypto";
import { requireUser } from "@/lib/auth";
import { MailShell } from "@/components/mail/mail-shell";
import { unifiedCounts } from "@/lib/mail";
import { mailAccount, mailAccountsFor, providerFor, splitMailId } from "@/lib/mail";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Composer, type ComposerDefaults } from "@/components/mail/composer";
import { redirect } from "next/navigation";

export const metadata = { title: "Redactar" };

const quote = (text: string | null, who: string, date: string) =>
  `\n\nEl ${new Date(date).toLocaleString("es-DO", { timeZone: "America/Santo_Domingo" })}, ${who} escribió:\n` +
  (text ?? "")
    .split("\n")
    .map((l) => `> ${l}`)
    .join("\n");

export default async function ComposePage({
  searchParams,
}: {
  searchParams: Promise<{ reply?: string; todos?: string; reenviar?: string; to?: string; subject?: string; body?: string }>;
}) {
  const { user } = await requireUser();
  const sp = await searchParams;
  const accounts = await mailAccountsFor(user.id);
  const counts = accounts.length ? await unifiedCounts(accounts) : null;
  if (!accounts.length) redirect("/correo/cuentas");
  let defaults: ComposerDefaults = { to: sp.to, subject: sp.subject, body: sp.body };
  const sourceId = sp.reply ?? sp.reenviar;
  if (sourceId) {
    const { accountId, providerId } = splitMailId(sourceId);
    const acc = await mailAccount(user.id, accountId);
    const p = providerFor(acc);
    try {
      const m = await p.get(providerId);
      const who = `${m.from.name} <${m.from.address}>`;
      if (sp.reply) {
        const others = sp.todos
          ? [m.to, m.cc]
              .join(",")
              .split(",")
              .map((s) => s.trim())
              .filter((s) => s && !s.toLowerCase().includes(acc.email))
              .join(", ")
          : "";
        defaults = {
          accountId: acc.id,
          to: m.replyTo || m.from.address,
          cc: others || undefined,
          subject: /^re:/i.test(m.subject) ? m.subject : `Re: ${m.subject}`,
          body: quote(m.text, who, m.date),
          inReplyTo: m.messageId,
          references: [m.references, m.messageId].filter(Boolean).join(" "),
          threadId: acc.kind === "gmail" ? m.threadId : undefined,
        };
      } else {
        defaults = {
          accountId: acc.id,
          subject: /^(fwd?|rv):/i.test(m.subject) ? m.subject : `Rv: ${m.subject}`,
          body: `\n\n---------- Mensaje reenviado ----------\nDe: ${who}\nFecha: ${m.date}\nAsunto: ${m.subject}\nPara: ${m.to}\n\n${m.text ?? ""}`,
        };
      }
    } finally {
      await p.close?.();
    }
  }
  const draftKey = createHash("sha256").update(JSON.stringify(["matrix-mail", user.id, sp.reply, sp.todos, sp.reenviar, sp.to, sp.subject, sp.body])).digest("hex");
  const snapshot = await readDraft(user.id, draftKey);
  return (
    <MailShell composing accounts={accounts} counts={counts}>
    <div className="mx-auto max-w-4xl">
      <PageHeader title={sp.reply ? "Responder" : sp.reenviar ? "Reenviar" : "Nuevo correo"} />
      <Card>
        <CardContent className="pt-4">
          <Composer replyId={sp.reply} snapshot={snapshot} key={draftKey} draftKey={draftKey} accounts={accounts.map((a) => ({ id: a.id, email: a.email, label: a.label, isDefault: a.isDefault, signature: a.signature }))} defaults={defaults} />
        </CardContent>
      </Card>
    </div>
    </MailShell>
  );
}
