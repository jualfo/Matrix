import * as React from "react";
import { Badge as ArcBadge, type BadgeTone } from "@/components/arc/badge/badge";
import { Kbd as ArcKbd } from "@/components/arc/kbd/kbd";

/** Etiqueta de estado: el Badge de Arc con sus tonos (neutral, success, info, warning, danger). */
export function Badge({ tone, className, children, title, style, role, id }: { tone?: BadgeTone | null; className?: string; children?: React.ReactNode; title?: string; style?: React.CSSProperties; role?: string; id?: string }) {
  return (
    <ArcBadge tone={tone ?? "neutral"} size="sm" className={className} title={title} style={style} role={role} id={id}>
      {children}
    </ArcBadge>
  );
}

/** Tecla: la tecla de Arc. Con texto como «⌘K» o «mod+k» se dibujan las teclas de Arc. */
export function Kbd({ className, children }: { className?: string; children?: React.ReactNode }) {
  if (typeof children === "string" && /^[\w+⌘⇧⌥^]+$/.test(children) && children.length <= 12)
    return <ArcKbd keys={children.replace("⌘", "mod+").replace(/\+$/, "")} size="sm" className={className} />;
  return <ArcKbd size="sm" className={className}>{children}</ArcKbd>;
}
