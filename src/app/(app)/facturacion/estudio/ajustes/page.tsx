import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import EcfSettingsPage from "../../ecf/page";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "e-CF y DGII · Estudio de facturas" };

/** Los ajustes de e-CF y DGII dentro del estudio, con vuelta directa a las facturas. */
export default async function StudioEcfSettings() {
  if (!(await requirePermission("billing.view"))) return <Forbidden what="Facturación" />;
  return (
    <div className="grid gap-3">
      <Link href="/facturacion/estudio" className="inline-flex w-fit items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground">
        <ArrowLeft className="size-3.5" /> Volver al estudio de facturas
      </Link>
      <EcfSettingsPage />
    </div>
  );
}
