"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Maximize2, Minimize2, Plus, SquareTerminal, X } from "lucide-react";
import { TerminalSession, type Status } from "./terminal-view";
import { cn } from "@/lib/utils";

export type DockServer = { id: string; name: string; host: string };
type Tab = { key: string; serverId: string; title: string };
type Size = "min" | "normal" | "max";

type Ctx = { open: (serverId: string) => void; servers: DockServer[]; enabled: boolean };
const TerminalCtx = createContext<Ctx>({ open: () => {}, servers: [], enabled: false });
export const useTerminals = () => useContext(TerminalCtx);

const STORE = "matrix.terminal.tabs";

/**
 * Terminales que siguen abiertas mientras navegas por Matrix: viven en el layout,
 * no en la página, así que cambiar de módulo no corta la conexión SSH.
 */
export function TerminalProvider({ servers, enabled, children }: { servers: DockServer[]; enabled: boolean; children: React.ReactNode }) {
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [active, setActive] = useState("");
  const [size, setSize] = useState<Size>("normal");
  const [height, setHeight] = useState(360);
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [restored, setRestored] = useState<Tab[]>([]);

  // Tras recargar la página, ofrece reabrir las pestañas que había (sin reconectar solo).
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORE) ?? "[]") as Tab[];
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage solo existe en el navegador
      if (saved.length) setRestored(saved.filter((t) => servers.some((s) => s.id === t.serverId)));
    } catch {}
  }, [servers]);
  useEffect(() => {
    try {
      sessionStorage.setItem(STORE, JSON.stringify(tabs));
    } catch {}
  }, [tabs]);

  const open = useCallback(
    (serverId: string) => {
      const s = servers.find((x) => x.id === serverId);
      if (!s) return;
      setTabs((t) => {
        const n = t.filter((x) => x.serverId === serverId).length;
        const key = `${serverId}-${Date.now()}`;
        setActive(key);
        return [...t, { key, serverId, title: n ? `${s.name} (${n + 1})` : s.name }];
      });
      setSize((z) => (z === "min" ? "normal" : z));
      setRestored([]);
    },
    [servers],
  );

  const close = (key: string) => {
    setTabs((t) => {
      const next = t.filter((x) => x.key !== key);
      if (active === key) setActive(next.at(-1)?.key ?? "");
      return next;
    });
  };

  const onStatus = useCallback((key: string, s: Status) => setStatus((m) => (m[key] === s ? m : { ...m, [key]: s })), []);

  const startDrag = (e: React.PointerEvent) => {
    const y0 = e.clientY;
    const h0 = height;
    const move = (ev: PointerEvent) => setHeight(Math.min(window.innerHeight - 120, Math.max(180, h0 + (y0 - ev.clientY))));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const panelHeight = size === "max" ? "calc(100dvh - 3.5rem)" : size === "min" ? "2.5rem" : `${height}px`;

  return (
    <TerminalCtx.Provider value={{ open, servers, enabled }}>
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
        {enabled && (tabs.length > 0 || restored.length > 0) && (
          <section className="relative mx-2 mb-2 flex shrink-0 flex-col overflow-hidden rounded-xl border border-white/10 bg-[#101218] text-zinc-200 shadow-sm" style={{ height: panelHeight }} aria-label="Terminales">
            {size === "normal" && <div onPointerDown={startDrag} className="absolute inset-x-0 -top-1 z-10 h-2 cursor-row-resize" aria-hidden />}
            <div className="flex h-10 shrink-0 items-center gap-1 overflow-x-auto border-b border-white/10 px-2 text-xs [scrollbar-width:none]">
              <SquareTerminal size={16} className="mx-1 shrink-0 text-emerald-300" />
              {tabs.map((t) => (
                <div
                  key={t.key}
                  className={cn("flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1", active === t.key ? "bg-white/10 font-medium text-zinc-100" : "text-zinc-400 hover:bg-white/5")}
                >
                  <span className={cn("size-1.5 rounded-full", status[t.key] === "ready" ? "bg-emerald-300" : status[t.key] === "error" ? "bg-red-400" : status[t.key] === "connecting" || status[t.key] === "auth" ? "bg-amber-300" : "bg-zinc-500")} />
                  <button
                    onClick={() => {
                      setActive(t.key);
                      if (size === "min") setSize("normal");
                    }}
                  >
                    {t.title}
                  </button>
                  <button onClick={() => close(t.key)} aria-label={`Cerrar ${t.title}`} className="rounded p-0.5 hover:bg-white/10">
                    <X className="size-3" />
                  </button>
                </div>
              ))}
              {restored.length > 0 && tabs.length === 0 && (
                <span className="flex items-center gap-2 text-zinc-400">
                  Tenías {restored.length} terminal{restored.length > 1 ? "es" : ""} abierta{restored.length > 1 ? "s" : ""}:
                  {restored.map((t) => (
                    <button key={t.key} onClick={() => open(t.serverId)} className="rounded-lg border border-white/10 px-2 py-0.5 hover:bg-white/10">
                      {t.title}
                    </button>
                  ))}
                  <button onClick={() => setRestored([])} aria-label="Descartar" className="rounded p-0.5 hover:bg-white/10">
                    <X className="size-3" />
                  </button>
                </span>
              )}
              <select className="ml-1 h-7 shrink-0 rounded-lg border border-white/10 bg-[#101218] px-1.5 text-xs text-zinc-300 hover:bg-white/5" value="" onChange={(e) => e.target.value && open(e.target.value)} aria-label="Abrir otra terminal">
                <option value="">+ Nueva</option>
                {servers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <div className="ml-auto flex shrink-0 items-center gap-0.5 text-zinc-300">
                <button onClick={() => setSize(size === "min" ? "normal" : "min")} className="grid size-8 place-items-center rounded-lg hover:bg-white/10" aria-label={size === "min" ? "Mostrar" : "Minimizar"}>
                  {size === "min" ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                </button>
                <button onClick={() => setSize(size === "max" ? "normal" : "max")} className="grid size-8 place-items-center rounded-lg hover:bg-white/10" aria-label={size === "max" ? "Restaurar" : "Maximizar"}>
                  {size === "max" ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
                </button>
              </div>
            </div>
            <div className={cn("min-h-0 flex-1", size === "min" && "invisible")}>
              {tabs.map((t) => (
                <div key={t.key} className={cn("h-full", active === t.key ? "block" : "hidden")}>
                  <TerminalSession serverId={t.serverId} label={servers.find((s) => s.id === t.serverId)?.host} visible={active === t.key && size !== "min"} autoConnect onStatus={(s) => onStatus(t.key, s)} />
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </TerminalCtx.Provider>
  );
}

/** Botón para abrir un servidor en el panel de terminales. */
export function OpenTerminalButton({ serverId, children, className }: { serverId: string; children?: React.ReactNode; className?: string }) {
  const { open, enabled } = useTerminals();
  if (!enabled) return null;
  return (
    <button type="button" onClick={() => open(serverId)} className={cn("inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs hover:bg-accent", className)}>
      {children ?? (
        <>
          <Plus className="size-3.5" /> Abrir terminal
        </>
      )}
    </button>
  );
}
