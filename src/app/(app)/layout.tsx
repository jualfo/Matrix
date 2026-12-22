import { readPanel } from "@/lib/actions/panel";
import { timeAgo } from "@/lib/utils";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { asc, desc, eq, inArray, ne, isNull } from "drizzle-orm";
import { PROVIDERS } from "@/lib/ai/runner";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { AppShell } from "@/components/shell/app-shell";
import { unreadAlertCount } from "@/lib/alerts";
import { can } from "@/lib/auth/permissions";
import { spotifyAccount } from "@/lib/spotify";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireUser();
  const prefs = await cookies();
  const terminal = can(user.role, "infra.terminal");
  const [projects, alerts, recent, servers, convs, iaProjects, panel, spotify] = await Promise.all([
    db()
    .select({ slug: schema.projects.slug, name: schema.projects.name, key: schema.projects.key, color: schema.projects.color })
    .from(schema.projects)
    .where(ne(schema.projects.status, "archived"))
    .orderBy(desc(schema.projects.updatedAt)),
    unreadAlertCount(),
    db().select().from(schema.alerts).orderBy(desc(isNull(schema.alerts.readAt)), desc(schema.alerts.id)).limit(25),
    terminal ? db().select({ id: schema.servers.id, name: schema.servers.name, host: schema.servers.host }).from(schema.servers).orderBy(asc(schema.servers.name)) : Promise.resolve([]),
    // Conversaciones de IA para el menú del teléfono (en escritorio las muestra la barra de IA).
    db()
      .select({ id: schema.aiConversations.id, title: schema.aiConversations.title, provider: schema.aiConversations.provider, pinned: schema.aiConversations.pinned, unread: schema.aiConversations.unread, section: schema.aiConversations.section, projectId: schema.aiConversations.projectId, archivedAt: schema.aiConversations.archivedAt })
      .from(schema.aiConversations)
      .where(eq(schema.aiConversations.userId, user.id))
      .orderBy(desc(schema.aiConversations.pinned), desc(schema.aiConversations.updatedAt))
      .limit(60),
    db().select({ id: schema.projects.id, name: schema.projects.name, color: schema.projects.color }).from(schema.projects).where(inArray(schema.projects.status, ["active", "paused"])).orderBy(asc(schema.projects.name)),
    readPanel(),
    spotifyAccount(user.id).catch(() => null),
  ]);
  return (
    <Suspense>
      <AppShell music={!!spotify} home={can(user.role, "infra.manage")} appearance={panel} initialExpanded={prefs.get("matrix_nav")?.value === "wide"}
        theme={prefs.get("matrix_theme")?.value === "light" ? "light" : "dark"} user={{ name: user.name, email: user.email, image: user.image, role: user.role }} projects={projects} alerts={alerts} notifications={recent.map(a => ({
          id: String(a.id), title: a.title, time: timeAgo(a.createdAt), description: a.body?.slice(0, 300) || undefined,
          href: a.href?.startsWith("/") && !a.href.startsWith("//") ? a.href : undefined,
          read: !!a.readAt, tone: a.severity === "info" ? "info" : "warning",
        }))} servers={servers} terminal={terminal} onboarding={!user.onboardedAt}
        ia={{ projects: iaProjects, items: convs.map((c) => ({ id: c.id, title: c.title, color: PROVIDERS[c.provider].color, pinned: c.pinned, unread: c.unread, section: c.section, projectId: c.projectId, archived: !!c.archivedAt })) }}>
        {children}
      </AppShell>
    </Suspense>
  );
}
