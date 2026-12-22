import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/table";
import { legalNumber } from "@/lib/legal/pdf";
import { STATUS_LABEL, STATUS_TONE } from "@/lib/legal/documents";
import type { LegalDocument } from "@/db/schema";

type Row = LegalDocument & { clientName: string | null; project: { name: string; slug: string } | null };

const day = (d: Date | null) => (d ? new Intl.DateTimeFormat("es-DO", { dateStyle: "medium", timeZone: "America/Santo_Domingo" }).format(d) : "—");

/** Lista de documentos legales (portal y perfil del proyecto). */
export function LegalDocumentsTable({ rows, showProject = true }: { rows: Row[]; showProject?: boolean }) {
  return (
    <DataTable minWidth={640}>
      <thead>
        <tr>
          <th>Documento</th>
          <th>Cliente</th>
          {showProject && <th>Proyecto</th>}
          <th>Estado</th>
          <th>Creado</th>
          <th>Aceptado</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td>
              <Link href={`/legal/${r.id}`} className="font-medium hover:underline">
                {r.title}
              </Link>
              <span className="block text-xs text-muted-foreground">{legalNumber(r.number)}</span>
            </td>
            <td>{r.clientName ?? r.signerName ?? "—"}</td>
            {showProject && <td>{r.project ? <Link href={`/proyectos/${r.project.slug}/legal`} className="hover:underline">{r.project.name}</Link> : "—"}</td>}
            <td>
              <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
            </td>
            <td>{day(r.createdAt)}</td>
            <td>{day(r.signedAt)}</td>
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}
