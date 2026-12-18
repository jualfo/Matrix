"use client";
import { useEffect, useRef, useState } from "react";
import { Building2, Loader2, Search, User } from "lucide-react";
import { cn } from "@/lib/utils";

export type RncHit = { rnc: string; name: string; commercialName: string | null; activity: string | null; status: string | null; regime: string | null };

const fmt = (r: string) => (r.length === 11 ? `${r.slice(0, 3)}-${r.slice(3, 10)}-${r.slice(10)}` : `${r.slice(0, 1)}-${r.slice(1, 3)}-${r.slice(3, 8)}-${r.slice(8)}`);

/** Buscador en el padrón de la DGII: escribe un RNC, una cédula o un nombre. */
export function RncLookup({ onPick, className }: { onPick: (hit: RncHit) => void; className?: string }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<RncHit[]>([]);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (q.trim().length < 3) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const res = await fetch(`/api/dgii/rnc?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        setHits(res.ok ? ((await res.json()) as RncHit[]) : []);
        setOpen(true);
      } catch {}
      setBusy(false);
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  return (
    <div ref={box} className={cn("relative", className)}>
      <div className="relative">
        <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => hits.length && setOpen(true)}
          placeholder="Buscar en la DGII por RNC, cédula o nombre…"
          className="h-9 w-full rounded-md border border-input bg-muted/30 pl-9 pr-9 text-sm outline-none focus-visible:border-ring"
          aria-label="Buscar contribuyente en la DGII"
        />
        {busy && <Loader2 className="absolute right-3 top-2.5 size-4 animate-spin text-muted-foreground" />}
      </div>
      {open && q.trim().length >= 3 && (
        <div className="absolute z-20 mt-1 max-h-80 w-full overflow-y-auto rounded-lg border border-border bg-popover shadow-xl">
          {hits.map((h) => (
            <button
              key={h.rnc}
              type="button"
              onClick={() => {
                onPick(h);
                setOpen(false);
                setQ("");
              }}
              className="flex w-full items-start gap-3 px-3 py-2 text-left hover:bg-accent"
            >
              {h.rnc.length === 11 ? <User className="mt-0.5 size-4 shrink-0 text-muted-foreground" /> : <Building2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">{h.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {fmt(h.rnc)}
                  {h.commercialName ? ` · ${h.commercialName}` : ""}
                  {h.activity ? ` · ${h.activity}` : ""}
                </span>
              </span>
              <span className={cn("shrink-0 rounded px-1.5 py-px text-[10px]", h.status === "ACTIVO" ? "bg-success/15 text-success" : "bg-warning/15 text-warning")}>{h.status ?? "—"}</span>
            </button>
          ))}
          {!hits.length && !busy && <p className="px-3 py-3 text-xs text-muted-foreground">Sin resultados en el padrón. Si es una persona sin RNC, escribe la cédula a mano.</p>}
        </div>
      )}
    </div>
  );
}
