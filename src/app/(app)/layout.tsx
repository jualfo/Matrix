import { Suspense } from "react";
import { desc, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { AppShell } from "@/components/shell/app-shell";
import { unreadAlertCount } from "@/lib/alerts";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireUser();
  const [projects, alerts] = await Promise.all([
    db()
    .select({ slug: schema.projects.slug, name: schema.projects.name, key: schema.projects.key, color: schema.projects.color })
    .from(schema.projects)
    .where(ne(schema.projects.status, "archived"))
    .orderBy(desc(schema.projects.updatedAt)),
    unreadAlertCount(),
  ]);
  return (
    <Suspense>
      <AppShell user={{ name: user.name, email: user.email, image: user.image, role: user.role }} projects={projects} alerts={alerts}>
        {children}
      </AppShell>
    </Suspense>
  );
}
