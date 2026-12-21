import { and, count, desc, eq, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { readPanel } from "@/lib/actions/panel";
import { getBillingSettings } from "@/lib/billing/settings";
import { toFlat, TIMEZONE_IDS } from "@/lib/settings-center";
import { PageHeader } from "@/components/ui/page-header";
import { SettingsCenter } from "@/components/settings/settings-center";
import { securityControls } from "@/components/settings/security-controls";

const SECTIONS: Record<string, string> = { perfil: "profile", apariencia: "appearance", inicio: "home", seguridad: "security", sesiones: "sessions", facturacion: "billing" };

export const metadata = { title: "Ajustes" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ seccion?: string }> }) {
  const { user, session } = await requireUser();
  const { seccion } = await searchParams;
  const d = db();
  const billingAllowed = can(user.role, "billing.ecf");
  const [[tz], panel, billing, jar, [codes], accounts, sessions] = await Promise.all([
    d
      .select()
      .from(schema.settings)
      .where(and(eq(schema.settings.scope, "user"), eq(schema.settings.ownerId, user.id), eq(schema.settings.key, "timezone")))
      .limit(1),
    readPanel(),
    billingAllowed ? getBillingSettings() : Promise.resolve(null),
    cookies(),
    d.select({ n: count() }).from(schema.backupCodes).where(and(eq(schema.backupCodes.userId, user.id), isNull(schema.backupCodes.usedAt))),
    d.select().from(schema.oauthAccounts).where(eq(schema.oauthAccounts.userId, user.id)),
    d.select().from(schema.sessions).where(eq(schema.sessions.userId, user.id)).orderBy(desc(schema.sessions.lastSeenAt)),
  ]);
  const zone = tz?.value as string | undefined;
  const values = toFlat({
    name: user.name,
    timezone: zone && (TIMEZONE_IDS as readonly string[]).includes(zone) ? zone : "America/Santo_Domingo",
    theme: jar.get("matrix_theme")?.value === "light" ? "light" : "dark",
    panel,
    billing: billing && {
      razonSocial: billing.razonSocial, nombreComercial: billing.nombreComercial, rnc: billing.rnc, correo: billing.correo,
      telefono: billing.telefono, website: billing.website, firmaNombre: billing.firmaNombre,
      dueDays: [0, 7, 15, 30, 45, 60].includes(billing.dueDays) ? billing.dueDays : 15,
      ecfEnvironment: billing.ecfEnvironment, sello: billing.sello,
    },
  });
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-5 md:px-6 md:py-6">
      <PageHeader title="Ajustes" description="Busca cualquier ajuste con ⌘K o /. Los cambios se guardan juntos." />
      <SettingsCenter
        values={values}
        billing={billingAllowed}
        initialSection={seccion ? SECTIONS[seccion] : undefined}
        controls={securityControls({ backupCodes: Number(codes.n), accounts, sessions, currentSessionId: session.id })}
      />
    </div>
  );
}
