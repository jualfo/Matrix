import { notFound } from "next/navigation";
import { moduleById } from "@/lib/modules";
import { PageHeader } from "@/components/ui/page-header";
import { ComingSoon } from "@/components/coming-soon";

export async function generateMetadata({ params }: { params: Promise<{ module: string }> }) {
  return { title: moduleById((await params).module)?.label ?? "Módulo" };
}

export default async function ModulePage({ params, searchParams }: { params: Promise<{ module: string }>; searchParams: Promise<{ s?: string }> }) {
  const m = moduleById((await params).module);
  if (!m || m.ready) notFound();
  const { s } = await searchParams;
  return (
    <>
      <PageHeader title={s ? `${m.label} · ${s}` : m.label} description={m.description} />
      <ComingSoon title={m.label} phase={m.phase} description={m.description} />
    </>
  );
}
