"use client";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCasa } from "./store";
import { DOMAIN_LABEL, EntityIcon, ago, domainOf, isOn, stateText, unavailable } from "./controls";

export function EntityTable() {
  const { states, areaOf, open, now, loaded } = useCasa();
  const [q, setQ] = useState("");
  const [domain, setDomain] = useState("");
  const [area, setArea] = useState("");
  const [onlyProblems, setOnlyProblems] = useState(false);
  const domains = useMemo(() => [...new Set(states.map((s) => domainOf(s.id)))].sort((a, b) => (DOMAIN_LABEL[a] ?? a).localeCompare(DOMAIN_LABEL[b] ?? b, "es")), [states]);
  const areas = useMemo(() => [...new Set(states.map((s) => areaOf(s.id)).filter((a): a is string => !!a))].sort(), [states, areaOf]);
  const rows = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return states
      .filter((s) => (!domain || domainOf(s.id) === domain) && (!area || areaOf(s.id) === area) && (!onlyProblems || unavailable(s)) && (!ql || s.name.toLowerCase().includes(ql) || s.id.includes(ql) || s.state.toLowerCase().includes(ql)))
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
  }, [states, q, domain, area, onlyProblems, areaOf]);
  const problems = states.filter(unavailable).length;

  if (!loaded) return <p className="py-10 text-center text-sm text-muted-foreground">Cargando…</p>;
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-[1_1_14rem]">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, entity_id o estado…" className="h-9 w-full rounded-lg border border-border bg-background pl-8 pr-3 text-[13px]" />
        </label>
        <select value={domain} onChange={(e) => setDomain(e.target.value)} className="h-9 min-w-0 rounded-lg border border-border bg-background px-2 text-xs" aria-label="Tipo">
          <option value="">Todos los tipos ({states.length})</option>
          {domains.map((d) => (
            <option key={d} value={d}>
              {DOMAIN_LABEL[d] ?? d} ({states.filter((s) => domainOf(s.id) === d).length})
            </option>
          ))}
        </select>
        <select value={area} onChange={(e) => setArea(e.target.value)} className="h-9 min-w-0 rounded-lg border border-border bg-background px-2 text-xs" aria-label="Área">
          <option value="">Todas las áreas</option>
          {areas.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        {problems > 0 && (
          <button onClick={() => setOnlyProblems((v) => !v)} className={cn("h-9 rounded-lg border px-3 text-xs", onlyProblems ? "border-warning bg-warning/15" : "border-border text-muted-foreground")}>
            No disponibles ({problems})
          </button>
        )}
      </div>
      <div className="overflow-hidden rounded-xl border border-border">
        <ul className="divide-y divide-border">
          {rows.map((s) => (
            <li key={s.id}>
              <button onClick={() => open(s.id)} className="flex w-full min-w-0 items-center gap-3 px-3 py-2.5 text-left hover:bg-accent/40">
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-full", isOn(s) ? "bg-amber-400/90 text-black" : "bg-muted text-muted-foreground", unavailable(s) && "opacity-50")}>
                  <EntityIcon s={s} className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">{s.name}</span>
                  <span className="block truncate font-mono text-[11px] text-muted-foreground">
                    {s.id}
                    {areaOf(s.id) ? ` · ${areaOf(s.id)}` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className={cn("block max-w-[9rem] truncate text-[13px] tabular-nums sm:max-w-[14rem]", unavailable(s) && "text-muted-foreground")}>{stateText(s, now)}</span>
                  <span className="block text-[10px] text-muted-foreground">{ago(s.changed, now)}</span>
                </span>
              </button>
            </li>
          ))}
          {!rows.length && <li className="p-8 text-center text-sm text-muted-foreground">Nada coincide.</li>}
        </ul>
      </div>
    </div>
  );
}
