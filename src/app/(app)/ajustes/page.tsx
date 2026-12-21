import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { readPanel } from "@/lib/actions/panel";
import { getBillingSettings } from "@/lib/billing/settings";
import { toFlat, TIMEZONE_IDS } from "@/lib/settings-center";
import { PageHeader } from "@/components/ui/page-header";
import { SettingsCenter } from "@/components/settings/settings-center";

export const metadata = { title: "Ajustes" };

export default async function SettingsPage() {
  const { user } = await requireUser();
  const billingAllowed = can(user.role, "billing.ecf");
  const [[tz], panel, billing, jar] = await Promise.all([
    db()
      .select()
      .from(schema.settings)
      .where(and(eq(schema.settings.scope, "user"), eq(schema.settings.ownerId, user.id), eq(schema.settings.key, "timezone")))
      .limit(1),
    readPanel(),
    billingAllowed ? getBillingSettings() : Promise.resolve(null),
    cookies(),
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
    <>
      <PageHeader title="Ajustes" description="Busca cualquier ajuste con ⌘K o /. Los cambios se guardan juntos." />
      <SettingsCenter values={values} billing={billingAllowed} />
    </>
  );
}
