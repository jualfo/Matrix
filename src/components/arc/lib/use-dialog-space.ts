"use client";
import { useLayoutEffect, type RefObject } from "react";

/** Reserva espacio solo dentro de un diálogo desplazable. */
export function useDialogSpace(open: boolean, root: RefObject<HTMLElement | null>, surface: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const host = root.current, box = surface.current;
    const dialog = host?.closest<HTMLElement>(".matrix-dialog");
    if (!open || !host || !box || !dialog) return;
    const previous = host.style.marginBottom;
    const measure = () => {
      host.style.setProperty("margin-bottom", Math.ceil(box.offsetHeight + 8) + "px");
      const top = host.getBoundingClientRect().top - dialog.getBoundingClientRect().top;
      const needed = top + host.offsetHeight + box.offsetHeight + 12 - dialog.clientHeight;
      if (needed > 0) dialog.scrollBy({ top: Math.max(0, Math.min(needed, top - 8)), behavior: "instant" });
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(box);
    return () => {
      resize.disconnect();
      host.style.setProperty("margin-bottom", previous);
    };
  }, [open, root, surface]);
}
