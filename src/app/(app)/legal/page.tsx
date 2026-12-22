import Link from "next/link";
import { FileSignature, Plus, Scale } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { Forbidden } from "@/components/forbidden";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { MetricCard } from "@/components/arc/metric-card/metric-card";
import { LegalDocumentsTable } from "@/components/legal/documents-table";
import { documentsFor, listTemplates } from "@/lib/legal/documents";

export const metadata = { title: "Legal" };

const FILTERS = [
  { id: "", label: "Todos" },
  { id: "draft", label: "Borradores" },
  { id: "sent", label: "Esperando aceptación" },
  { id: "signed", label: "Aceptados" },
  { id: "void", label: "Anulados" },
] as const;

export default async function LegalPortal({ searchParams }: { searchParams: Promise<{ estado?: string; q?: string }> }) {
  const { user } = await requireUser();
  if (!can(user.role, "legal.view")) return <Forbidden what="los documentos legales" />;
  const sp = await searchParams;
  const [all, templates] = await Promise.all([documentsFor(), listTemplates(true)]);
  const q = (sp.q ?? "").trim().toLowerCase();
  const rows = all.filter((r) => (!sp.estado || r.status === sp.estado) && (!q || [r.title, r.clientName, r.project?.name, r.signerName, r.signerEmail].some((v) => v?.toLowerCase().includes(q))));
  const count = (s: string) => all.filter((r) => r.status === s).length;

  return (
    <div className="grid gap-[var(--space-5)]">
      <PageHeader
        title="Legal"
        description="Contratos y documentos de tus clientes y proyectos, con aceptación electrónica."
        actions={
          <Button asChild>
            <Link href="/legal/nuevo">
              <Plus className="size-4" /> Nuevo documento
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-[var(--space-3)] md:grid-cols-4">
        <MetricCard label="Documentos" value={all.length} context={`${templates.length} plantillas`} />
        <MetricCard label="Borradores" value={count("draft")} context="Sin enviar" />
        <MetricCard label="Esperando aceptación" value={count("sent")} context="Enlace enviado" />
        <MetricCard label="Aceptados" value={count("signed")} context="Con constancia" />
      </div>

      <section className="grid gap-[var(--space-3)]">
        <div className="flex flex-wrap items-center gap-2">
          {FILTERS.map((f) => (
            <Button key={f.id} asChild size="sm" variant={(sp.estado ?? "") === f.id ? "default" : "outline"}>
              <Link href={f.id ? `/legal?estado=${f.id}` : "/legal"}>{f.label}</Link>
            </Button>
          ))}
          <form className="ml-auto" action="/legal">
            {sp.estado && <input type="hidden" name="estado" value={sp.estado} />}
            <Input name="q" defaultValue={sp.q} placeholder="Buscar por título, cliente o proyecto" className="w-64" />
          </form>
        </div>
        {rows.length ? (
          <LegalDocumentsTable rows={rows} />
        ) : (
          <EmptyState icon={FileSignature} title={all.length ? "Nada con ese filtro" : "Aún no hay documentos"} description="Crea un contrato desde una plantilla: Matrix lo llena con los datos del cliente y del proyecto." action={<Button asChild><Link href="/legal/nuevo">Nuevo documento</Link></Button>} />
        )}
      </section>

      <section className="grid gap-[var(--space-3)]">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Plantillas</h2>
          <Button asChild size="sm" variant="outline">
            <Link href="/legal/plantillas/nueva">
              <Plus className="size-4" /> Nueva plantilla
            </Link>
          </Button>
        </div>
        <div className="grid gap-[var(--space-3)] md:grid-cols-2">
          {templates.map((t) => (
            <Card key={t.id}>
              <CardContent className="grid gap-2 p-[var(--space-4)]">
                <div className="flex items-start gap-2">
                  <Scale className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{t.name}</p>
                    {t.description && <p className="text-sm text-muted-foreground">{t.description}</p>}
                  </div>
                  {t.demo && <Badge tone="info">DEMO</Badge>}
                  {!t.active && <Badge>Inactiva</Badge>}
                </div>
                <p className="text-xs text-muted-foreground">{t.fields.length} preguntas en {new Set(t.fields.map((f) => f.step)).size} pasos</p>
                <div className="flex gap-2">
                  <Button asChild size="sm">
                    <Link href={`/legal/nuevo?plantilla=${t.id}`}>Usar</Link>
                  </Button>
                  <Button asChild size="sm" variant="ghost">
                    <Link href={`/legal/plantillas/${t.id}`}>Editar</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
