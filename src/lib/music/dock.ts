import { cn } from "@/lib/utils";

/** Dónde va el mini reproductor: abajo a la derecha; en IA 360 sube para no tapar la caja de mensaje. */
export function dockPosition(pathname: string) {
  return cn(
    "pointer-events-none fixed right-3 z-40 w-[min(21rem,calc(100vw-1.5rem))] md:right-4",
    pathname.startsWith("/ia") ? "bottom-40 md:bottom-44" : "bottom-3 md:bottom-4",
  );
}
