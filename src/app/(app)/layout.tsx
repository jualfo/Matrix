import { cookies } from "next/headers";
import { Suspense } from "react";
import { asc, desc, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { AppShell } from "@/components/shell/app-shell";
import { unreadAlertCount } from "@/lib/alerts";
import { can } from "@/lib/auth/permissions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireUser();
  const prefs = await cookies();
  const terminal = can(user.role, "infra.terminal");
  const [projects, alerts, servers] = await Promise.all([
    db()
    .select({ slug: schema.projects.slug, name: schema.projects.name, key: schema.projects.key, color: schema.projects.color })
    .from(schema.projects)
    .where(ne(schema.projects.status, "archived"))
    .orderBy(desc(schema.projects.updatedAt)),
    unreadAlertCount(),
    terminal ? db().select({ id: schema.servers.id, name: schema.servers.name, host: schema.servers.host }).from(schema.servers).orderBy(asc(schema.servers.name)) : Promise.resolve([]),
  ]);
  return (
    <Suspense>
      <AppShell initialExpanded={prefs.get("matrix_nav")?.value === "wide"}
        theme={prefs.get("matrix_theme")?.value === "light" ? "light" : "dark"} user={{ name: user.name, email: user.email, image: user.image, role: user.role }} projects={projects} alerts={alerts} servers={servers} terminal={terminal}>
        {children}
      </AppShell>
    </Suspense>
  );
}
