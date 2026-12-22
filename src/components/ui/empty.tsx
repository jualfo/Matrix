import type { LucideIcon } from "lucide-react";
import { EmptyState as ArcEmptyState } from "@/components/arc/empty-state/empty-state";

/** Estado vacío: el EmptyState de Arc (icono, título, texto y acción con sus transiciones). */
export function EmptyState({ icon: IconC, title, description, action }: { icon?: LucideIcon; title: string; description?: string; action?: React.ReactNode }) {
  return <ArcEmptyState title={title} description={description ?? ""} action={action} icon={IconC ? <IconC className="size-5" aria-hidden /> : undefined} />;
}
