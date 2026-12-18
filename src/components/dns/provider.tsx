"use client";
import { useActionState } from "react";
import { Download, ExternalLink } from "lucide-react";
import { connectGodaddy, disconnectGodaddy, importGodaddyDomains, type DnsState } from "@/lib/actions/dns";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export function GodaddyCard({ status }: { status: { connected: true; keyHint: string; verifiedAt: string | null } | { connected: false } }) {
  const [state, action] = useActionState<DnsState, FormData>(connectGodaddy, undefined);
  const [imp, doImport] = useActionState<DnsState, FormData>(importGodaddyDomains, undefined);
  return (
    <Card className="mb-4">
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            Proveedor DNS · GoDaddy {status.connected ? <Badge tone="success">Conectado</Badge> : <Badge>Sin conectar</Badge>}
          </CardTitle>
          <CardDescription>Con la llave de la API de GoDaddy, Matrix puede ver y cambiar los registros DNS de tus dominios.</CardDescription>
        </div>
        {status.connected && (
          <div className="flex gap-2">
            <form action={doImport}>
              <SubmitButton size="sm" variant="outline">
                <Download /> Importar dominios
              </SubmitButton>
            </form>
            <form action={disconnectGodaddy}>
              <Button size="sm" variant="ghost" className="text-muted-foreground">
                Desconectar
              </Button>
            </form>
          </div>
        )}
      </CardHeader>
      <CardContent className="grid gap-3">
        {status.connected ? (
          <p className="text-xs text-muted-foreground">
            Llave {status.keyHint} · guardada cifrada{status.verifiedAt ? ` · verificada ${new Date(status.verifiedAt).toLocaleDateString("es-DO")}` : ""}
          </p>
        ) : (
          <>
            <ol className="grid gap-1 text-xs text-muted-foreground">
              <li>
                1. Entra en{" "}
                <a href="https://developer.godaddy.com/keys" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-foreground underline">
                  developer.godaddy.com/keys <ExternalLink className="size-3" />
                </a>{" "}
                con tu cuenta de GoDaddy.
              </li>
              <li>2. «Create New API Key», entorno <b>Production</b> (no OTE).</li>
              <li>3. Copia la Key y el Secret y pégalos aquí. El Secret solo se muestra una vez.</li>
            </ol>
            <form action={action} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" autoComplete="off">
              <Field label="Key">
                <Input name="key" required autoComplete="off" spellCheck={false} className="font-mono" />
              </Field>
              <Field label="Secret">
                <Input name="secret" type="password" required autoComplete="new-password" className="font-mono" />
              </Field>
              <SubmitButton>Conectar</SubmitButton>
            </form>
          </>
        )}
        {(state?.error || imp?.error) && <p className="text-xs text-destructive">{state?.error ?? imp?.error}</p>}
        {(state?.info || imp?.info) && <p className="text-xs text-success">{imp?.info ?? state?.info}</p>}
      </CardContent>
    </Card>
  );
}
