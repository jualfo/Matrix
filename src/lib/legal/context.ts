import type { LegalField } from "@/db/schema";
import { formatTaxId } from "@/lib/billing/tax-id";
import type { LegalContext } from "./template";

/** Lo mínimo del proveedor, cliente y proyecto que usan las plantillas (sirve en el servidor y en el asistente). */
export type ProviderInfo = { razonSocial: string; rnc: string; direccion: string; correo?: string | null; telefono: string };
export type ClientInfo = { name: string; rnc: string | null; kind: string; address: string | null; email: string | null; phone: string | null; contactName: string | null; currency: string };
export type ProjectInfo = { name: string; domain: string | null; description: string | null };

/** Datos del proveedor (Ajustes de facturación), del cliente y del proyecto para rellenar plantillas. */
export function baseContext(s: ProviderInfo, client?: ClientInfo | null, project?: ProjectInfo | null, today = ""): LegalContext {
  const doc = (kind: string | undefined, rnc: string | null | undefined) => (rnc ? `${rnc.replace(/\D/g, "").length === 11 ? "portador(a) de la cédula" : "RNC"} núm. ${formatTaxId(rnc)}` : kind === "person" ? "portador(a) de la cédula núm. __________" : "RNC núm. __________");
  return {
    hoy: today,
    "proveedor.nombre": s.razonSocial,
    "proveedor.rnc": s.rnc ? formatTaxId(s.rnc) : "",
    "proveedor.documento": doc("person", s.rnc),
    "proveedor.direccion": s.direccion,
    "proveedor.correo": s.correo ?? "",
    "proveedor.telefono": s.telefono,
    "cliente.nombre": client?.name ?? "",
    "cliente.rnc": client?.rnc ? formatTaxId(client.rnc) : "",
    "cliente.documento": doc(client?.kind, client?.rnc),
    "cliente.direccion": client?.address ?? "",
    "cliente.correo": client?.email ?? "",
    "cliente.telefono": client?.phone ?? "",
    "cliente.representante": client?.contactName || (client?.kind === "person" ? client.name : ""),
    "cliente.moneda": client?.currency ?? "DOP",
    "proyecto.nombre": project?.name ?? "",
    "proyecto.dominio": project?.domain ?? "",
    "proyecto.descripcion": project?.description ?? "",
  };
}

/** Valores iniciales del cuestionario: lo que ya hay, lo que sale de `source` y los valores por defecto. */
export function prefill(fields: LegalField[], ctx: LegalContext, data: Record<string, string> = {}) {
  const out: Record<string, string> = {};
  for (const f of fields) out[f.key] = data[f.key] ?? (f.source ? ctx[f.source] : undefined) ?? f.default ?? "";
  return out;
}

