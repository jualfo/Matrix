import { CheckCircle2, XCircle } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { PROVIDERS, providerStatus } from "@/lib/ai/runner";
import { AI_PROVIDERS } from "@/db/schema";
import { IaShell } from "@/components/ai/ia-shell";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { and, eq, gte } from "drizzle-orm";
import { db, schema } from "@/db";
import { providerHealth } from "@/lib/ai/health";
import { ProviderHealth } from "@/components/ai/provider-health";

export const metadata = { title: "Conexiones de IA" };

const STEPS: Record<string, string[]> = {
  claude: ["sudo -iu matrixai claude", "Escribe /login y elige «Claude account with subscription».", "Abre el enlace, autoriza con tu cuenta y pega el código. Luego /exit."],
  codex: ["sudo -iu matrixai codex login --device-auth", "Abre el enlace que aparece, entra con tu cuenta de ChatGPT y escribe el código."],
  gemini: ["sudo -iu matrixai env NO_BROWSER=true gemini", "Elige «Login with Google», abre el enlace, autoriza y pega el código. Luego /quit."],
};

export default async function ConnectionsPage() {
  const { user } = await requireUser();
  const since = new Date(new Date().getTime() - 30 * 86_400_000);
  const replies = await db()
    .select({ provider: schema.aiMessages.provider, createdAt: schema.aiMessages.createdAt, durationMs: schema.aiMessages.durationMs, error: schema.aiMessages.error })
    .from(schema.aiMessages)
    .innerJoin(schema.aiConversations, eq(schema.aiConversations.id, schema.aiMessages.conversationId))
    .where(and(eq(schema.aiMessages.role, "assistant"), eq(schema.aiConversations.userId, user.id), gte(schema.aiMessages.createdAt, since)));
  const health = providerHealth(
    AI_PROVIDERS.map((id) => {
      const st = providerStatus(id);
      const models = PROVIDERS[id].models.filter((m) => m.id).map((m) => m.label);
      return { id, name: PROVIDERS[id].label, detail: `${PROVIDERS[id].plan}${models.length ? ` · ${models.join(", ")}` : ""}`, connected: st.connected, installed: st.installed };
    }),
    replies.filter((r): r is typeof r & { provider: string } => !!r.provider),
  );
  return (
    <IaShell userId={user.id}>
      <div className="mx-auto w-full max-w-3xl overflow-y-auto px-6 py-6">
        <PageHeader
          title="Conexiones"
          description="Matrix usa tus planes (no créditos de API). Cada cuenta se conecta una vez en el servidor, en el usuario aislado «matrixai»."
        />
        <div className="grid gap-4">
          <ProviderHealth providers={health} />
          <h2 id="conectar" className="pt-2 text-sm font-medium">Conectar cuentas</h2>
          {AI_PROVIDERS.map((p) => {
            const st = providerStatus(p);
            return (
              <Card key={p}>
                <CardHeader>
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full" style={{ background: PROVIDERS[p].color }} /> {PROVIDERS[p].label}
                    </CardTitle>
                    <CardDescription>{PROVIDERS[p].plan}</CardDescription>
                  </div>
                  {st.connected ? (
                    <Badge tone="success">
                      <CheckCircle2 className="size-3" /> Conectado
                    </Badge>
                  ) : (
                    <Badge tone={st.installed ? "warning" : "danger"}>
                      <XCircle className="size-3" /> {st.installed ? "Sin conectar" : "No instalado"}
                    </Badge>
                  )}
                </CardHeader>
                {!st.connected && (
                  <CardContent className="grid gap-2 text-[13px]">
                    <p className="text-muted-foreground">
                      Abre la{" "}
                      <Link href="/infra/terminal" className="underline">
                        terminal
                      </Link>{" "}
                      del servidor y:
                    </p>
                    <ol className="ml-5 list-decimal space-y-1">
                      {STEPS[p].map((s, i) => (
                        <li key={i}>{i === 0 ? <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{s}</code> : s}</li>
                      ))}
                    </ol>
                  </CardContent>
                )}
              </Card>
            );
          })}
          <p className="text-xs text-muted-foreground">
            Por seguridad las CLIs corren sin herramientas (no ejecutan comandos ni leen archivos) y como un usuario que no tiene acceso a Matrix ni a tus webs.
          </p>
        </div>
      </div>
    </IaShell>
  );
}
