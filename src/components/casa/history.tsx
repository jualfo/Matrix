"use client";
import { useEffect, useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCasa } from "./store";
import { domainOf } from "./controls";
import { HistoryChart, type Series } from "./history-chart";
import { Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

type Log = { when: string; name?: string; message?: string; entity_id?: string; state?: string; context_name?: string; context_domain?: string; context_service?: string };
const RANGES = [
  [1, "1 h"],
  [6, "6 h"],
  [24, "24 h"],
  [72, "3 días"],
  [168, "7 días"],
] as const;

export function HistoryExplorer() {
  const { states, open } = useCasa();
  const [picked, setPicked] = useState<string[]>([]);
  const [hours, setHours] = useState(24);
  const [hist, setHist] = useState<{ key: string; series: Series[]; from: number; to: number } | null>(null);
  const [log, setLog] = useState<{ key: string; rows: Log[] } | null>(null);
  const [adding, setAdding] = useState("");
  // Por defecto, los sensores de temperatura y humedad.
  const defaults = useMemo(() => states.filter((s) => ["temperature", "humidity"].includes(String(s.attrs.device_class))).slice(0, 4).map((s) => s.id), [states]);
  const ids = picked.length ? picked : defaults;
  const key = `${ids.join(",")}|${hours}`;

  useEffect(() => {
    if (!ids.length) return;
    let stop = false;
    fetch(`/api/casa/history?entity=${encodeURIComponent(ids.join(","))}&hours=${hours}`)
      .then((r) => r.json())
      .then((j) => !stop && setHist({ key: `${ids.join(",")}|${hours}`, series: j.series ?? [], from: j.from, to: j.to }));
    return () => {
      stop = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `ids` cambia cuando cambia `key`
  }, [key]);

  useEffect(() => {
    let stop = false;
    const h = Math.min(hours, 72);
    fetch(`/api/casa/logbook?hours=${h}`)
      .then((r) => r.json())
      .then((j) => !stop && setLog({ key: String(h), rows: j.rows ?? [] }));
    return () => {
      stop = true;
    };
  }, [hours]);

  const options = states.filter((s) => !ids.includes(s.id) && !["zone", "event", "conversation", "tts", "notify"].includes(domainOf(s.id))).sort((a, b) => a.name.localeCompare(b.name, "es"));
  const name = (id?: string) => (id ? (states.find((s) => s.id === id)?.name ?? id) : "");

  return (
    <div className="grid gap-5">
      <section className="grid gap-3 rounded-xl border border-border p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          {ids.map((id) => (
            <span key={id} className="flex items-center gap-1 rounded-full border border-border bg-muted/40 py-1 pl-3 pr-1 text-xs">
              {name(id)}
              <Button variant="ghost" size="icon-sm" onClick={() => setPicked(ids.filter((x) => x !== id))}  aria-label={`Quitar ${name(id)}`}>
                <X className="size-3" />
              </Button>
            </span>
          ))}
          <label className="flex min-w-0 items-center gap-1 text-xs">
            <Plus className="size-3.5 text-muted-foreground" />
            <Select
              value={adding}
              onChange={(e) => {
                if (e.target.value && ids.length < 8) setPicked([...ids, e.target.value]);
                setAdding("");
              }}
              className="h-8 max-w-[14rem]"
              aria-label="Añadir entidad"
            >
              <option value="">Añadir entidad…</option>
              {options.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </label>
          <div className="ml-auto flex gap-1">
            {RANGES.map(([h, l]) => (
              <button key={h} onClick={() => setHours(h)} className={cn("rounded-full border px-2.5 py-1 text-xs", hours === h ? "border-primary bg-primary/10" : "border-border text-muted-foreground")}>
                {l}
              </button>
            ))}
          </div>
        </div>
        {!ids.length ? (
          <p className="py-8 text-center text-xs text-muted-foreground">Añade una entidad para ver su historial.</p>
        ) : hist?.key === key ? (
          <HistoryChart series={hist.series} from={hist.from} to={hist.to} height={220} />
        ) : (
          <p className="py-10 text-center text-xs text-muted-foreground">Cargando historial…</p>
        )}
      </section>

      <section className="grid gap-2">
        <h2 className="text-sm font-semibold">Registro de la casa</h2>
        <ul className="max-h-[60dvh] divide-y divide-border overflow-y-auto rounded-xl border border-border text-[13px]">
          {log?.rows.map((r, i) => (
            <li key={i} className="flex gap-3 px-3 py-2">
              <span className="w-24 shrink-0 text-[11px] text-muted-foreground tabular-nums">{new Date(r.when).toLocaleString("es-DO", { timeZone: "America/Santo_Domingo", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
              <span className="min-w-0 flex-1 wrap-anywhere">
                {r.entity_id ? (
                  <Button variant="ghost" size="sm" onClick={() => open(r.entity_id!)} >
                    {r.name ?? r.entity_id}
                  </Button>
                ) : (
                  <b className="font-medium">{r.name}</b>
                )}{" "}
                {r.message ?? r.state}
                {(r.context_name || r.context_service) && <span className="block text-[11px] text-muted-foreground">por {r.context_name ?? `${r.context_domain}.${r.context_service}`}</span>}
              </span>
            </li>
          ))}
          {log && !log.rows.length && <li className="p-6 text-center text-xs text-muted-foreground">Sin movimientos.</li>}
          {!log && <li className="p-6 text-center text-xs text-muted-foreground">Cargando…</li>}
        </ul>
      </section>
    </div>
  );
}
