import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { haStatus } from "@/lib/ha/client";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { CasaDashboard } from "@/components/casa/dashboard";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Casa" };

export default async function CasaPage() {
  if (!(await requirePermission("infra.manage"))) return <Forbidden what="Casa" />;
  const st = await haStatus();
  return (
    <>
      <PageHeader
        title="Casa"
        description="Tu Home Assistant dentro de Matrix, en vivo. Toca el icono para encender o apagar y el nombre para ver todos los controles."
        actions={
          st.url ? (
            <Button asChild variant="outline">
              <a href={st.url} target="_blank" rel="noreferrer">
                <ExternalLink /> Abrir Home Assistant
              </a>
            </Button>
          ) : undefined
        }
      />
      {st.connected ? (
        <CasaDashboard />
      ) : (
        <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">
          Conecta tu Home Assistant en{" "}
          <Link href="/casa/conexion" className="text-foreground underline">
            Casa › Conexión
          </Link>
          .
        </p>
      )}
    </>
  );
}
