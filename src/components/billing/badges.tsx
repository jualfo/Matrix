import { Badge } from "@/components/ui/badge";
import type { EcfStatus, InvoiceStatus } from "@/db/schema";

export function InvoiceStatusBadge({ status, overdue, kind }: { status: InvoiceStatus; overdue?: boolean; kind: string }) {
  if (kind === "quote") return <Badge tone="info">Cotización</Badge>;
  if (overdue) return <Badge tone="danger">Vencida</Badge>;
  const map = { draft: ["neutral", "Borrador"], issued: ["warning", "Por cobrar"], paid: ["success", "Cobrada"], void: ["neutral", "Anulada"] } as const;
  const [tone, label] = map[status];
  return <Badge tone={tone}>{label}</Badge>;
}

export function EcfBadge({ status }: { status: EcfStatus }) {
  if (status === "none") return null;
  const map = {
    pending: ["neutral", "e-CF firmando"],
    sent: ["info", "DGII: en proceso"],
    accepted: ["success", "DGII: aceptado"],
    conditional: ["warning", "DGII: aceptado condicional"],
    rejected: ["danger", "DGII: rechazado"],
    error: ["danger", "e-CF: error de envío"],
  } as const;
  const [tone, label] = map[status];
  return <Badge tone={tone}>{label}</Badge>;
}
