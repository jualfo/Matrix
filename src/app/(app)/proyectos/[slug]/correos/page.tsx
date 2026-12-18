import Link from "next/link";
import { eq } from "drizzle-orm";
import { Mail, PenSquare } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getProjectBySlug } from "@/lib/queries";
import { mailAccountsFor, unifiedList } from "@/lib/mail";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty";
import { MailList } from "@/components/mail/mail-list";

/** Correos del proyecto: los del cliente (correo, CC y dominio) y los del dominio del proyecto. */
export default async function ProjectMail({ params }: { params: Promise<{ slug: string }> }) {
  const { user } = await requireUser();
  const p = await getProjectBySlug((await params).slug);
  const [client] = p.clientId ? await db().select().from(schema.clients).where(eq(schema.clients.id, p.clientId)).limit(1) : [];
  const terms = new Set<string>();
  const addEmail = (e?: string | null) => {
    if (!e) return;
    const v = e.trim().toLowerCase();
    if (!v) return;
    const domain = v.split("@")[1];
    // Dominio del cliente, salvo proveedores públicos.
    if (domain && !/^(gmail|hotmail|outlook|yahoo|icloud|live)\./.test(domain)) terms.add(domain);
    else terms.add(v);
  };
  addEmail(client?.email);
  client?.ccEmails?.split(",").forEach(addEmail);
  if (p.domain) terms.add(p.domain.replace(/^www\./, ""));
  const accounts = await mailAccountsFor(user.id);
  if (!accounts.length) return <EmptyState icon={Mail} title="Conecta tus correos" action={<Button asChild><Link href="/correo/cuentas">Conectar</Link></Button>} />;
  if (!terms.size)
    return (
      <EmptyState
        icon={Mail}
        title="Sin filtro de correos"
        description="Asigna un cliente con correo o un dominio al proyecto para ver aquí sus correos."
        action={
          <Button asChild>
            <Link href={`/proyectos/${p.slug}/ajustes`}>Ajustes del proyecto</Link>
          </Button>
        }
      />
    );
  const list = [...terms];
  // Gmail entiende OR; en IMAP se busca el primer término.
  const page = await unifiedList(accounts, { folder: "inbox", query: list.length > 1 ? `{${list.join(" ")}}` : list[0], limit: 20 });
  const meta = Object.fromEntries(accounts.map((a) => [a.id, { email: a.email, color: a.color }]));
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        Filtrando por: {list.join(", ")}
        <Button asChild size="sm" className="ml-auto">
          <Link href={`/correo/redactar?to=${encodeURIComponent(client?.email ?? "")}&subject=${encodeURIComponent(p.name)}`}>
            <PenSquare /> Escribir al cliente
          </Link>
        </Button>
      </div>
      {page.errors.map((e) => (
        <p key={e.accountId} className="text-xs text-destructive">
          {e.label}: {e.message}
        </p>
      ))}
      <Card className="overflow-hidden">
        {page.messages.length ? <MailList messages={page.messages} accounts={meta} back={`/proyectos/${p.slug}/correos`} /> : <p className="py-10 text-center text-sm text-muted-foreground">No hay correos.</p>}
      </Card>
    </div>
  );
}
