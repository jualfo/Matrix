import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { MessageCircle } from "lucide-react";
import { db, schema } from "@/db";
import { requirePermission, requireUser } from "@/lib/auth";
import { deleteInstagramContact, takeOverInstagram } from "@/lib/actions/instagram";
import { env } from "@/lib/env";
import { IG_USERNAME, isEnabled, secrets, verifyToken } from "@/lib/instagram/config";
import { KEYWORDS } from "@/lib/instagram/flow";
import { timeAgo } from "@/lib/utils";
import { AgentControls } from "@/components/instagram/agent-controls";
import { Forbidden } from "@/components/forbidden";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DeleteForm } from "@/components/ui/confirm-delete";
import { EmptyState } from "@/components/ui/empty";
import { PageHeader } from "@/components/ui/page-header";
import { SubmitButton } from "@/components/ui/submit";

export const metadata = { title: "Instagram" };

const STEP = {
  question: { label: "En conversación", tone: "info" },
  name: { label: "Falta el nombre", tone: "info" },
  whatsapp: { label: "Falta el WhatsApp", tone: "info" },
  done: { label: "Contacto completo", tone: "success" },
  human: { label: "Te toca responder", tone: "warning" },
  stopped: { label: "No quiere mensajes", tone: "neutral" },
} as const;

export default async function InstagramPage({ searchParams }: { searchParams: Promise<{ contacto?: string }> }) {
  if (!(await requirePermission("settings.workspace"))) return <Forbidden what="Instagram" />;
  await requireUser();
  const { contacto } = await searchParams;
  const [enabled, keys, contacts] = await Promise.all([isEnabled(), secrets(), db().select().from(schema.igContacts).orderBy(desc(schema.igContacts.updatedAt)).limit(100)]);
  const [selected] = contacto ? await db().select().from(schema.igContacts).where(eq(schema.igContacts.id, contacto)).limit(1) : [];
  const messages = selected ? await db().select().from(schema.igMessages).where(eq(schema.igMessages.contactId, selected.id)).orderBy(asc(schema.igMessages.createdAt)).limit(300) : [];
  const nameOf = (c: (typeof contacts)[number]) => c.name ?? (c.username ? `@${c.username}` : `Persona ${c.id.slice(-4)}`);

  return (
    <>
      <PageHeader title="Instagram" description={`Agente de @${IG_USERNAME}: responde a ${Object.keys(KEYWORDS).join(", ")} y te pasa el contacto.`} />
      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Agente</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="flex flex-wrap gap-2">
              <Badge tone={enabled ? "success" : "neutral"}>{enabled ? "Encendido" : "Apagado"}</Badge>
              <Badge tone={keys.token ? "success" : "warning"}>{keys.token ? "Token guardado" : "Falta IG_ACCESS_TOKEN"}</Badge>
              <Badge tone={keys.appSecret ? "success" : "warning"}>{keys.appSecret ? "Clave secreta guardada" : "Falta META_APP_SECRET"}</Badge>
            </div>
            <AgentControls enabled={enabled} />
            <details className="text-[13px]">
              <summary className="cursor-pointer">Datos para configurar los webhooks en Meta</summary>
              <dl className="mt-2 grid gap-2">
                <div>
                  <dt className="text-xs text-muted-foreground">URL de devolución de llamada</dt>
                  <dd className="break-all font-mono text-xs">{env().APP_URL}/api/instagram/webhook</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Token de verificación</dt>
                  <dd className="break-all font-mono text-xs">{verifyToken()}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">URL de la política de privacidad</dt>
                  <dd className="break-all font-mono text-xs">{env().APP_URL}/privacidad</dd>
                </div>
              </dl>
            </details>
          </CardContent>
        </Card>

        {selected && (
          <Card>
            <CardHeader>
              <CardTitle>{nameOf(selected)}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="flex flex-wrap items-center gap-2 text-[13px]">
                <Badge tone={STEP[selected.step].tone}>{STEP[selected.step].label}</Badge>
                {selected.keyword && <Badge>{selected.keyword}</Badge>}
                {selected.username && (
                  <a className="hover:underline" href={`https://www.instagram.com/${encodeURIComponent(selected.username)}/`} target="_blank" rel="noreferrer">
                    @{selected.username}
                  </a>
                )}
                {selected.whatsapp && (
                  <a className="hover:underline" href={`https://wa.me/${selected.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">
                    WhatsApp {selected.whatsapp}
                  </a>
                )}
              </div>
              <ol className="grid gap-2">
                {messages.map((m) => (
                  <li key={m.id} className={`max-w-[85%] rounded-md border border-border p-2 text-[13px] ${m.direction === "out" ? "justify-self-end bg-accent/40" : "justify-self-start"}`}>
                    <p className="whitespace-pre-wrap wrap-anywhere">{m.text}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {m.direction === "in" && m.kind === "comment" ? "Comentario · " : ""}
                      {timeAgo(m.createdAt)}
                    </p>
                    {m.error && <p className="text-[11px] text-destructive">No se envió: {m.error}</p>}
                  </li>
                ))}
              </ol>
              <div className="flex flex-wrap gap-2">
                {["question", "name", "whatsapp"].includes(selected.step) && (
                  <form action={takeOverInstagram}>
                    <input type="hidden" name="id" value={selected.id} />
                    <SubmitButton variant="outline">Responder yo</SubmitButton>
                  </form>
                )}
                <DeleteForm action={deleteInstagramContact} title="¿Borrar este contacto y su conversación?">
                  <input type="hidden" name="id" value={selected.id} />
                  <Button type="submit" variant="ghost">Borrar contacto</Button>
                </DeleteForm>
              </div>
            </CardContent>
          </Card>
        )}

        {contacts.length === 0 ? (
          <EmptyState icon={MessageCircle} title="Sin contactos todavía" description="Aparecerán cuando alguien comente una palabra clave o escriba por DM con el agente encendido." />
        ) : (
          <Card className="divide-y divide-border">
            {contacts.map((c) => (
              <Link key={c.id} href={`/instagram?contacto=${encodeURIComponent(c.id)}`} className="flex flex-wrap items-center gap-3 p-3 text-[13px] hover:bg-accent/40">
                <span className="min-w-0 flex-1 truncate font-medium">{nameOf(c)}</span>
                {c.keyword && <Badge>{c.keyword}</Badge>}
                <Badge tone={STEP[c.step].tone}>{STEP[c.step].label}</Badge>
                <span className="text-xs text-muted-foreground">{timeAgo(c.updatedAt)}</span>
              </Link>
            ))}
          </Card>
        )}
      </div>
    </>
  );
}
