import { notFound } from "next/navigation";
import { PROJECT_SECTIONS } from "@/lib/project-sections";
import { ComingSoon } from "@/components/coming-soon";

const DESCRIPTIONS: Record<string, string> = {
  facturacion: "Facturas, cobros y estado de pagos de este proyecto",
  github: "Repo, ramas, PRs, issues y deploys del proyecto",
  archivos: "Documentos, diseños y entregables",
  correos: "Los correos del cliente y del proyecto, filtrados del centro de correos",
  calendario: "Reuniones y entregas del proyecto",
  infra: "Dominios, DNS, SSL y servidores con su terminal",
  apis: "APIs, keys y webhooks que usa el proyecto",
  ia: "Asistente con el contexto de este proyecto",
  equipo: "Quién trabaja en el proyecto y con qué rol",
};

export default async function ProjectSection({ params }: { params: Promise<{ seccion: string }> }) {
  const { seccion } = await params;
  const s = PROJECT_SECTIONS.find((x) => x.id === seccion);
  if (!s || s.ready) notFound();
  return <ComingSoon title={s.label} description={DESCRIPTIONS[seccion]} phase={seccion === "ia" || seccion === "apis" ? 3 : 2} />;
}
