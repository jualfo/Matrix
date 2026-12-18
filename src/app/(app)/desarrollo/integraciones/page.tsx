import Link from "next/link";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { providerStatus, PROVIDERS } from "@/lib/ai/runner";
import { AI_PROVIDERS } from "@/db/schema";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const metadata = { title: "Integraciones" };

type Row = { name: string; detail: string; ok: boolean; href?: string; note?: string };

export default async function IntegrationsPage() {
  const { user } = await requireUser();
  const e = env();
  const d = db();
  const [ints, mail] = await Promise.all([d.select().from(schema.integrations).where(eq(schema.integrations.userId, user.id)), d.select().from(schema.mailAccounts)]);
  const rows: Row[] = [
    { name: "Google (Gmail y Calendar)", ok: !!e.GOOGLE_CLIENT_ID, detail: ints.filter((i) => i.provider === "google").map((i) => i.account).join(", ") || "Sin cuentas conectadas", href: "/correo/cuentas" },
    { name: "GitHub", ok: !!e.GITHUB_CLIENT_ID, detail: ints.filter((i) => i.provider === "github").map((i) => i.account).join(", ") || "Sin conectar", href: "/github" },
    { name: "Correos de dominio (IMAP)", ok: mail.some((m) => m.kind === "imap"), detail: `${mail.filter((m) => m.kind === "imap").length} buzones`, href: "/correo/cuentas" },
    ...AI_PROVIDERS.map((id) => {
      const st = providerStatus(id);
      return { name: `IA · ${PROVIDERS[id].label}`, ok: st.connected, detail: st.connected ? `Conectado con tu plan ${PROVIDERS[id].plan}` : st.installed ? "Falta iniciar sesión" : "CLI no instalado", href: "/ia/conexiones" };
    }),
    { name: "DGII e-CF", ok: !!e.MATRIX_MASTER_KEY, detail: "Certificado y ambiente en Facturación", href: "/facturacion/ecf" },
    { name: "Cron interno", ok: !!e.CRON_SECRET, detail: "Monitores, webhooks, correo y recordatorios cada minuto" },
  ];
  return (
    <>
      <PageHeader title="Integraciones" description="El estado de cada conexión de Matrix con servicios externos." />
      <Card className="divide-y divide-border">
        {rows.map((r) => (
          <div key={r.name} className="flex flex-wrap items-center gap-3 p-3 text-[13px]">
            <span className={`size-2 rounded-full ${r.ok ? "bg-success" : "bg-muted-foreground"}`} />
            <span className="w-56 font-medium">{r.name}</span>
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{r.detail}</span>
            <Badge tone={r.ok ? "success" : "neutral"}>{r.ok ? "Activa" : "Pendiente"}</Badge>
            {r.href && (
              <Link href={r.href} className="text-xs hover:underline">
                Gestionar
              </Link>
            )}
          </div>
        ))}
      </Card>
    </>
  );
}
