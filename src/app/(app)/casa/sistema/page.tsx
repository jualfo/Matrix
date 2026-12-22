import { PageHeader } from "@/components/ui/page-header";
import { NeedHa } from "@/components/casa/need-ha";
import { SystemPanel } from "@/components/casa/system";
import { HaError, haConfig, haErrorLog, haStatus } from "@/lib/ha/client";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Sistema · Casa" };

export default async function SystemPage() {
  if (!(await requirePermission("infra.manage"))) return <Forbidden what="Casa" />;
  const st = await haStatus();
  let cfg: Awaited<ReturnType<typeof haConfig>> | null = null;
  let log = "";
  let error: string | null = null;
  if (st.connected) {
    try {
      cfg = await haConfig();
      log = await haErrorLog().catch(() => "");
    } catch (e) {
      error = e instanceof HaError ? e.message : "No se pudo leer Home Assistant";
    }
  }
  // Solo las últimas líneas del log (las más recientes primero).
  const lines = log.split("\n").filter(Boolean).slice(-400).reverse();
  return (
    <>
      <PageHeader title="Sistema" description="Estado de tu Home Assistant: versión, actualizaciones, comprobación de la configuración, recargas, copias de seguridad, reinicio y registro de errores." />
      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}
      <NeedHa>
        {cfg && <SystemPanel info={{ name: cfg.location_name, version: cfg.version, timeZone: cfg.time_zone, url: st.url ?? "" }} log={lines} />}
      </NeedHa>
    </>
  );
}
