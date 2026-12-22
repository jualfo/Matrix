import { asc, desc, eq, isNull, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { McpConnect } from "@/components/dev/forms";
import { ApiKeysPanel } from "@/components/dev/api-keys-panel";
import { toApiKeyRow } from "@/lib/dev/api-key-rows";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "API de Matrix" };

const ENDPOINTS = [
  ["GET", "/api/v1/resumen", "Resumen del día (proyectos, agenda, cobros, alertas). ?formato=texto devuelve una frase para Alexa."],
  ["GET", "/api/v1/proyectos", "Proyectos con progreso."],
  ["GET", "/api/v1/proyectos/{slug}", "Detalle: tareas, hitos y conteos."],
  ["GET", "/api/v1/tareas", "Tareas abiertas. ?proyecto=slug&estado=todo|doing|review|done"],
  ["POST", "/api/v1/tareas", '{"proyecto":"slug","titulo":"…","prioridad":"high","vence":"2026-12-31"}'],
  ["GET", "/api/v1/facturas", "Facturas por cobrar."],
  ["GET", "/api/v1/alertas", "Alertas sin leer."],
  ["GET", "/api/v1/agenda", "Agenda (Google + Matrix + tareas). ?dias=7"],
];

export default async function DevPage() {
  if (!(await requirePermission("settings.workspace"))) return <Forbidden what="Desarrollo" />;
  await requireUser();
  const [keys, projects] = await Promise.all([
    db()
      .select({ k: schema.apiKeys, owner: { name: schema.users.name, image: schema.users.image } })
      .from(schema.apiKeys)
      .leftJoin(schema.users, eq(schema.users.id, schema.apiKeys.userId))
      .where(isNull(schema.apiKeys.revokedAt))
      .orderBy(desc(schema.apiKeys.createdAt)),
    db().select({ id: schema.projects.id, name: schema.projects.name }).from(schema.projects).where(ne(schema.projects.status, "archived")).orderBy(asc(schema.projects.name)),
  ]);
  const now = new Date();
  const rows = keys.map(({ k, owner }) => toApiKeyRow(k, owner ?? { name: "Usuario eliminado" }, projects, now));
  const base = env().APP_URL;
  return (
    <>
      <PageHeader title="API de Matrix" description="Conecta Home Assistant, Alexa, scripts o la propia IA a tus datos de Matrix." />
      <div className="grid grid-cols-1 gap-4 wrap-anywhere">
        <Card className="border-brand/30">
          <CardHeader>
            <div>
              <CardTitle>Conectar Claude a Matrix (MCP)</CardTitle>
              <CardDescription>
                Claude podrá consultar y manejar Matrix desde cualquier chat: resumen del día, proyectos y tareas, correo, calendario, facturas, finanzas, padrón DGII, DNS, infraestructura y reservas.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <McpConnect base={base} />
          </CardContent>
        </Card>
        <ApiKeysPanel keys={rows} projects={projects} />
        <Card>
          <CardHeader>
            <CardTitle>Endpoints</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3">
            <div className="divide-y divide-border rounded-lg border border-border">
              {ENDPOINTS.map(([m, path, desc]) => (
                <div key={m + path} className="grid gap-1 p-3 lg:grid-cols-[4rem_18rem_minmax(0,1fr)] lg:items-center">
                  <Badge tone={m === "GET" ? "info" : "success"} className="w-fit">
                    {m}
                  </Badge>
                  <code className="font-mono text-xs">{path}</code>
                  <span className="text-xs text-muted-foreground">{desc}</span>
                </div>
              ))}
            </div>
            <pre className="whitespace-pre-wrap wrap-anywhere rounded-lg bg-black/40 p-3 font-mono text-xs">{`curl -H "Authorization: Bearer mx_…" ${base}/api/v1/resumen?formato=texto`}</pre>
            <p className="text-xs text-muted-foreground">
              Home Assistant: crea un sensor REST o un <code>rest_command</code> con esa URL y la cabecera; luego una automatización para que Alexa lea el resumen.
            </p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
