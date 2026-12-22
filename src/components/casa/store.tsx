"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { haCall } from "@/lib/actions/ha";
import { EntitySheet } from "./sheet";
import { Button } from "@/components/ui/button";

export type St = { id: string; state: string; name: string; attrs: Record<string, unknown>; changed: string };
export type Area = { id: string; name: string; entities: string[] };
export type CallOpts = { confirm?: string; guess?: string; response?: boolean };

type Ctx = {
  states: St[];
  byId: Map<string, St>;
  areas: Area[];
  areaOf: (id: string) => string | null;
  loaded: boolean;
  error: string | null;
  now: number;
  busy: boolean;
  message: { tone: "error" | "ok"; text: string } | null;
  setMessage: (m: { tone: "error" | "ok"; text: string } | null) => void;
  call: (domain: string, service: string, data?: Record<string, unknown>, opts?: CallOpts) => Promise<{ ok?: boolean; error?: string; response?: unknown }>;
  refresh: () => Promise<void>;
  open: (id: string | null) => void;
};

const C = createContext<Ctx | null>(null);
export const useCasa = () => {
  const v = useContext(C);
  if (!v) throw new Error("useCasa fuera de CasaProvider");
  return v;
};

/** Estado en vivo de Home Assistant para todas las páginas de Casa (un solo sondeo cada 4 s). */
export function CasaProvider({ children, enabled }: { children: React.ReactNode; enabled: boolean }) {
  const [data, setData] = useState<{ areas: Area[]; states: St[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const [guess, setGuess] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(0);
  const [message, setMessage] = useState<Ctx["message"]>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/casa/states", { cache: "no-store" });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "Error");
      setData(j);
      setNow(Date.now());
      setError(null);
      setGuess({});
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const first = setTimeout(refresh, 0);
    const t = setInterval(() => document.visibilityState === "visible" && void refresh(), 4000);
    const onVis = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [enabled, refresh]);

  const call: Ctx["call"] = useCallback(
    async (domain, service, d = {}, opts = {}) => {
      if (opts.confirm && !window.confirm(opts.confirm)) return { error: "Cancelado" };
      const entity = typeof d.entity_id === "string" ? d.entity_id : null;
      if (entity && opts.guess) setGuess((g) => ({ ...g, [entity]: opts.guess! }));
      setBusy((b) => b + 1);
      try {
        const r = await haCall(domain, service, d, { confirmed: !!opts.confirm, response: opts.response });
        if (r.error) setMessage({ tone: "error", text: r.error });
        return r;
      } finally {
        setBusy((b) => b - 1);
        setTimeout(refresh, 600);
      }
    },
    [refresh],
  );

  const value = useMemo<Ctx>(() => {
    const states = (data?.states ?? []).map((s) => (guess[s.id] ? { ...s, state: guess[s.id] } : s));
    const byId = new Map(states.map((s) => [s.id, s]));
    const areaIndex = new Map<string, string>();
    for (const a of data?.areas ?? []) for (const e of a.entities) areaIndex.set(e, a.name);
    return {
      states,
      byId,
      areas: data?.areas ?? [],
      areaOf: (id) => areaIndex.get(id) ?? null,
      loaded: !!data,
      error,
      now,
      busy: busy > 0,
      message,
      setMessage,
      call,
      refresh,
      open: setOpenId,
    };
  }, [data, guess, error, now, busy, message, call, refresh]);

  return (
    <C.Provider value={value}>
      {children}
      {message && (
        <div role="status" className={`fixed inset-x-3 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-start gap-2 rounded-xl border px-4 py-3 text-[13px] shadow-2xl ${message.tone === "error" ? "border-destructive/40 bg-popover text-destructive" : "border-border bg-popover"}`}>
          <span className="flex-1">{message.text}</span>
          <Button variant="ghost" size="sm" onClick={() => setMessage(null)}  aria-label="Cerrar aviso">
            ✕
          </Button>
        </div>
      )}
      <EntitySheet id={openId} onClose={() => setOpenId(null)} />
    </C.Provider>
  );
}
