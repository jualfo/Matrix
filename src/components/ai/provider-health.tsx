"use client";
import { useRouter } from "next/navigation";
import { ProviderStatus } from "@/components/arc/provider-status/provider-status";
import { AnthropicMark, GeminiColorMark, OpenaiMark } from "@/components/arc/provider-status/provider-status-marks";
import type { ProviderStatusItem } from "@/components/arc/provider-status/provider-status-types";

const MARKS: Record<string, React.ReactNode> = { claude: <AnthropicMark />, codex: <OpenaiMark />, gemini: <GeminiColorMark /> };

/** Estado de Claude, ChatGPT y Gemini medido con las respuestas reales de IA 360. Se refresca cada minuto. */
export function ProviderHealth({ providers }: { providers: Omit<ProviderStatusItem, "mark">[] }) {
  const router = useRouter();
  return (
    <ProviderStatus
      title="Proveedores de IA"
      providers={providers.map((p) => ({ ...p, mark: MARKS[p.id] }))}
      refreshInterval={60_000}
      onRefresh={async () => router.refresh()}
      onOpenIncident={() => document.getElementById("conectar")?.scrollIntoView({ behavior: "smooth" })}
      footnote="Calculado con tus respuestas de IA 360: disponibilidad diaria = respuestas sin error; latencia = mediana de las últimas 50."
    />
  );
}
