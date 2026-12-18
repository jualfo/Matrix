import { DeleteForm } from "@/components/ui/confirm-delete";
import { AlertTriangle, Mail } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { MailShell } from "@/components/mail/mail-shell";
import { unifiedCounts } from "@/lib/mail";
import { mailAccountsFor } from "@/lib/mail";
import { removeMailAccount, setDefaultMailAccount, updateMailAccount } from "@/lib/actions/mail";
import { env } from "@/lib/env";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { ImapForm } from "@/components/mail/imap-form";

export const metadata = { title: "Cuentas de correo" };

export default async function MailAccountsPage({ searchParams }: { searchParams: Promise<{ error?: string; conectado?: string }> }) {
  const { user } = await requireUser();
  const sp = await searchParams;
  const accounts = await mailAccountsFor(user.id);
  const counts = accounts.length ? await unifiedCounts(accounts) : null;
  const googleOn = !!(env().GOOGLE_CLIENT_ID && env().GOOGLE_CLIENT_SECRET);
  return (
    <MailShell accounts={accounts} counts={counts}>
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Cuentas de correo" description="Todas aparecen juntas en la bandeja unificada." />
      {sp.conectado && <p className="mb-3 rounded-md border border-success/30 bg-success/10 px-3 py-2 text-xs text-success">Cuenta de Google conectada (Gmail y Calendar).</p>}
      {sp.error && <p className="mb-3 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">No se pudo conectar la cuenta de Google.</p>}
      <div className="grid gap-4">
        {accounts.length > 0 && (
          <Card className="divide-y divide-border">
            {accounts.map((a) => (
              <details key={a.id} className="group">
                <summary className="flex cursor-pointer list-none items-center gap-3 p-3">
                  <span className="size-2.5 rounded-full" style={{ background: a.color }} />
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium">{a.email}</p>
                    <p className="text-xs text-muted-foreground">
                      {a.kind === "gmail" ? "Gmail" : `IMAP ${a.imapHost}`} · {a.label}
                    </p>
                  </div>
                  {a.lastError && (
                    <span className="flex items-center gap-1 text-xs text-destructive" title={a.lastError}>
                      <AlertTriangle className="size-3.5" /> Error
                    </span>
                  )}
                  {a.isDefault && <Badge className="ml-auto">Predeterminada</Badge>}
                </summary>
                <div className="grid gap-3 border-t border-border bg-muted/20 p-3">
                  {a.lastError && <p className="text-xs text-destructive">{a.lastError}</p>}
                  <form action={updateMailAccount} className="grid gap-2 sm:grid-cols-[12rem_1fr_auto] sm:items-start">
                    <input type="hidden" name="id" value={a.id} />
                    <Input name="label" defaultValue={a.label} />
                    <Textarea name="signature" defaultValue={a.signature ?? ""} rows={2} placeholder="Firma" />
                    <Button size="sm" variant="secondary">
                      Guardar
                    </Button>
                  </form>
                  <div className="flex flex-wrap gap-2">
                    {!a.isDefault && (
                      <form action={setDefaultMailAccount}>
                        <input type="hidden" name="id" value={a.id} />
                        <Button size="sm" variant="outline">
                          Usar como predeterminada
                        </Button>
                      </form>
                    )}
                    {a.kind === "gmail" && (
                      <Button asChild size="sm" variant="outline">
                        <a href="/api/connect/google">Reconectar</a>
                      </Button>
                    )}
                    <DeleteForm title="Quitar cuenta de correo" action={removeMailAccount} className="ml-auto">
                      <input type="hidden" name="id" value={a.id} />
                      <Button size="sm" variant="ghost" className="text-destructive">
                        Quitar
                      </Button>
                    </DeleteForm>
                  </div>
                </div>
              </details>
            ))}
          </Card>
        )}
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <Mail className="size-4" /> Gmail
              </CardTitle>
              <CardDescription>Conecta una cuenta de Google. También activa tu Google Calendar en Matrix.</CardDescription>
            </div>
            <Button asChild disabled={!googleOn}>
              <a href="/api/connect/google" aria-disabled={!googleOn}>
                Conectar Gmail
              </a>
            </Button>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Correo de dominio (IMAP/SMTP)</CardTitle>
              <CardDescription>Hostinger, cPanel, CyberPanel u otro. La contraseña se guarda cifrada.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ImapForm />
          </CardContent>
        </Card>
      </div>
    </div>
    </MailShell>
  );
}
