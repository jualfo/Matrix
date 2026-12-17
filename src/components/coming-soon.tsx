import { Sparkles } from "lucide-react";
import { EmptyState } from "@/components/ui/empty";

export function ComingSoon({ title, phase, description }: { title: string; phase?: number; description?: string }) {
  return (
    <EmptyState
      icon={Sparkles}
      title={`${title} · Próximamente`}
      description={`${description ? description + ". " : ""}Llega en la fase ${phase ?? 2} de Matrix, siguiendo la documentación del proyecto.`}
    />
  );
}
