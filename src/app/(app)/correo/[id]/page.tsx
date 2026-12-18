import { MailReader } from "@/components/mail/mail-reader";
import { requireUser } from "@/lib/auth";
import { MailShell } from "@/components/mail/mail-shell";
import { mailAccountsFor, unifiedCounts } from "@/lib/mail";

export const metadata = { title: "Correo" };

export default async function MailMessagePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ back?: string }> }) {
  const { user } = await requireUser();
  const id = decodeURIComponent((await params).id);
  const { back: rawBack } = await searchParams;
  const back = rawBack?.startsWith("/correo") || rawBack?.startsWith("/proyectos/") ? rawBack : "/correo";
  const all = await mailAccountsFor(user.id);
  return <MailShell accounts={all} counts={await unifiedCounts(all)}>
    <MailReader key={id} id={id} userId={user.id} back={back} />
  </MailShell>;
}
