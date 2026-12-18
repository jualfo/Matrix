"use client";
import { useEffect, useRef } from "react";
import { useTerminals } from "@/components/infra/terminal-dock";

/** /infra/terminal?servidor=ID abre ese servidor en el panel una sola vez. */
export function AutoOpen({ serverId }: { serverId: string }) {
  const { open } = useTerminals();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    open(serverId);
  }, [open, serverId]);
  return null;
}
