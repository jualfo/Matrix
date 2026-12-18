import { Lock } from "lucide-react";
import { EmptyState } from "@/components/ui/empty";

export function Forbidden({ what }: { what: string }) {
  return <EmptyState icon={Lock} title={`No tienes acceso a ${what}`} description="Pide al Owner que cambie tu rol en Equipo." />;
}
