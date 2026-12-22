import * as React from "react";
import arc from "@/components/arc/card/card.module.css";
import { cn } from "@/lib/utils";

/** Superficie de tarjeta de Arc (borde, radio de panel y fondo de Arc) para agrupar contenido de cualquier forma. */
export function Card({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn(arc.card, "min-w-0", className)} {...props} />;
}
export function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("flex min-w-0 flex-wrap items-start justify-between gap-3 px-[var(--space-5)] pb-[var(--space-2)] pt-[var(--space-4)]", className)} {...props} />;
}
export function CardTitle({ className, ...props }: React.ComponentProps<"h3">) {
  return <h3 className={cn("m-0 text-[length:var(--text-sm)] font-medium leading-[var(--leading-body)] tracking-[var(--tracking-body)] text-foreground", className)} {...props} />;
}
export function CardDescription({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("m-0 text-[length:var(--text-xs)] leading-[var(--leading-body)] text-[color:var(--text-secondary)]", className)} {...props} />;
}
export function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("px-[var(--space-5)] pb-[var(--space-4)] pt-[var(--space-2)]", className)} {...props} />;
}
