import { CircleAlert } from "lucide-react";

export function FormError({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return <p role="alert" className="col-span-full flex min-w-0 items-start gap-2 rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2 text-sm text-destructive">
    <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0"/><span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
  </p>;
}
