import { timeAgo } from "@/lib/utils";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { asc, desc, ne, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { AppShell } from "@/components/shell/app-shell";
import { unreadAlertCount } from "@/lib/alerts";
import { can } from "@/lib/auth/permissions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireUser();
  const prefs = await cookies();
  const terminal = can(user.role, "infra.terminal");
  const [projects, alerts, recent, servers] = await Promise.all([
    db()
    .select({ slug: schema.projects.slug, name: schema.projects.name, key: schema.projects.key, color: schema.projects.color })
    .from(schema.projects)
    .where(ne(schema.projects.status, "archived"))
    .orderBy(desc(schema.projects.updatedAt)),
    unreadAlertCount(),
    db().select().from(schema.alerts).orderBy(desc(isNull(schema.alerts.readAt)), desc(schema.alerts.id)).limit(25),
    terminal ? db().select({ id: schema.servers.id, name: schema.servers.name, host: schema.servers.host }).from(schema.servers).orderBy(asc(schema.servers.name)) : Promise.resolve([]),
  ]);
  return (
    <Suspense>
      <AppShell initialExpanded={prefs.get("matrix_nav")?.value === "wide"}
        theme={prefs.get("matrix_theme")?.value === "light" ? "light" : "dark"} user={{ name: user.name, email: user.email, image: user.image, role: user.role }} projects={projects} alerts={alerts} notifications={recent.map(a => ({
          id: String(a.id), title: a.title, time: timeAgo(a.createdAt), description: a.body?.slice(0, 300) || undefined,
          href: a.href?.startsWith("/") && !a.href.startsWith("//") ? a.href : undefined,
          read: !!a.readAt, tone: a.severity === "info" ? "info" : "warning",
        }))} servers={servers} terminal={terminal}>
        {children}
      </AppShell>
    </Suspense>
  );
}
