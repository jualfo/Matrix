"use client";
import * as React from "react";
import { DialogContent as ArcDialogContent, type DialogContentProps } from "@/components/arc/dialog/dialog";

/** La ventana de Matrix es el Dialog de Arc. */
export { Dialog, DialogTrigger, DialogClose } from "@/components/arc/dialog/dialog";

const WIDTHS: Record<string, number> = { "max-w-sm": 384, "max-w-md": 448, "max-w-lg": 512, "max-w-xl": 576, "max-w-2xl": 672, "max-w-3xl": 768, "max-w-4xl": 896, "max-w-5xl": 1024 };

/** Contenido de la ventana de Arc. Las clases de ancho de antes (max-w-2xl…) fijan el ancho de la ventana de Arc. */
export function DialogContent({ className, style, ...props }: DialogContentProps) {
  const cls = className?.split(/\s+/) ?? [];
  const w = cls.map((c) => WIDTHS[c]).find(Boolean);
  const rest = cls.filter((c) => !WIDTHS[c]).join(" ") || undefined;
  return <ArcDialogContent className={rest} style={w ? { width: `min(calc(100vw - var(--space-8)), ${w}px)`, ...style } : style} {...props} />;
}
