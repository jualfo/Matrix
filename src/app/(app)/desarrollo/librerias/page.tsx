import { DeleteForm } from "@/components/ui/confirm-delete";
import { asc, eq, ne } from "drizzle-orm";
import { BookOpen, ExternalLink, KeyRound } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { deleteLibraryEntry } from "@/lib/actions/dev";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty";
import { LibraryForm } from "@/components/dev/forms";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Librería de APIs" };

export default async function LibraryPage() {
  if (!(await requirePermission("settings.workspace"))) return <Forbidden what="Desarrollo" />;
  const { user } = await requireUser();
  const d = db();
  const [rows, projects, vault] = await Promise.all([
    d.select().from(schema.apiLibrary).orderBy(asc(schema.apiLibrary.category), asc(schema.apiLibrary.name)),
    d.select({ id: schema.projects.id, name: schema.projects.name }).from(schema.projects).where(ne(schema.projects.status, "archived")).orderBy(asc(schema.projects.name)),
    d.select({ id: schema.vaultItems.id, name: schema.vaultItems.name }).from(schema.vaultItems).where(eq(schema.vaultItems.ownerId, user.id)).orderBy(asc(schema.vaultItems.name)),
  ]);
  return (
    <>
      <PageHeader title="Librería de APIs" description="Todas las APIs que usas: URL, documentación, panel y la credencial guardada en el Vault." />
      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Añadir API</CardTitle>
          </CardHeader>
          <CardContent>
            <LibraryForm projects={projects} vault={vault} />
          </CardContent>
        </Card>
        {rows.length === 0 ? (
          <EmptyState icon={BookOpen} title="La librería está vacía" />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {rows.map((r) => (
              <Card key={r.id}>
                <CardHeader>
                  <div className="min-w-0">
                    <CardTitle className="truncate">{r.name}</CardTitle>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {r.category && <Badge>{r.category}</Badge>}
                      {r.authType && <Badge tone="info">{r.authType}</Badge>}
                      {r.projectId && <Badge tone="neutral">{projects.find((p) => p.id === r.projectId)?.name}</Badge>}
                    </div>
                  </div>
                  <DeleteForm title="Eliminar entrada" action={deleteLibraryEntry}>
                    <input type="hidden" name="id" value={r.id} />
                    <Button size="sm" variant="ghost" className="text-muted-foreground">
                      Quitar
                    </Button>
                  </DeleteForm>
                </CardHeader>
                <CardContent className="grid gap-1.5 text-xs">
                  {r.baseUrl && <code className="truncate font-mono text-muted-foreground">{r.baseUrl}</code>}
                  <div className="flex flex-wrap gap-3">
                    {r.docsUrl && (
                      <a href={r.docsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">
                        <ExternalLink className="size-3" /> Docs
                      </a>
                    )}
                    {r.dashboardUrl && (
                      <a href={r.dashboardUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">
                        <ExternalLink className="size-3" /> Panel
                      </a>
                    )}
                    {r.vaultItemId && (
                      <a href="/vault" className="inline-flex items-center gap-1 hover:underline">
                        <KeyRound className="size-3" /> {vault.find((v) => v.id === r.vaultItemId)?.name ?? "Credencial"}
                      </a>
                    )}
                  </div>
                  {r.notes && <p className="text-muted-foreground">{r.notes}</p>}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
