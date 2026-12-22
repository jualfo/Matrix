"use client";
import { useEffect, useState } from "react";
import { Copy } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useCasa } from "./store";
import { CONTROLLABLE, EntityControls, EntityIcon, ago, domainOf, isOn, stateText } from "./controls";
import { HistoryChart, type Series } from "./history-chart";
import { Button } from "@/components/ui/button";

type Log = { when: string; name?: string; message?: string; state?: string; context_user_id?: string; context_event_type?: string; context_service?: string; context_domain?: string; context_name?: string; context_entity_id?: string };

const RANGES = [
  [6, "6 h"],
  [24, "24 h"],
  [168, "7 días"],
] as const;
const HIDDEN_ATTRS = new Set(["friendly_name", "icon", "entity_picture", "supported_features", "attribution"]);

/** Ficha de una entidad: controles completos, historial, registro y atributos. */
export function EntitySheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { byId, areaOf, now } = useCasa();
  const s = id ? byId.get(id) : undefined;
  const [tab, setTab] = useState<"control" | "historial" | "registro" | "atributos">("control");
  const [hours, setHours] = useState<number>(24);
  const [hist, setHist] = useState<{ key: string; series: Series[]; from: number; to: number } | null>(null);
  const [log, setLog] = useState<{ key: string; rows: Log[] } | null>(null);
  const [copied, setCopied] = useState(false);
  const [prevId, setPrevId] = useState(id);
  if (prevId !== id) {
    setPrevId(id);
    setTab("control");
  }
  const histKey = `${id}|${hours}`;

  useEffect(() => {
    if (!id || tab !== "historial") return;
    let stop = false;
    fetch(`/api/casa/history?entity=${encodeURIComponent(id)}&hours=${hours}`)
      .then((r) => r.json())
      .then((j) => !stop && setHist({ key: `${id}|${hours}`, series: j.series ?? [], from: j.from, to: j.to }))
      .catch(() => !stop && setHist({ key: `${id}|${hours}`, series: [], from: 0, to: 1 }));
    return () => {
      stop = true;
    };
  }, [id, tab, hours]);

  useEffect(() => {
    if (!id || tab !== "registro") return;
    let stop = false;
    fetch(`/api/casa/logbook?entity=${encodeURIComponent(id)}&hours=72`)
      .then((r) => r.json())
      .then((j) => !stop && setLog({ key: id, rows: j.rows ?? [] }))
      .catch(() => !stop && setLog({ key: id, rows: [] }));
    return () => {
      stop = true;
    };
  }, [id, tab]);

  if (!s) return null;
  const d = domainOf(s.id);
  const area = areaOf(s.id);
  const attrs = Object.entries(s.attrs).filter(([k]) => !HIDDEN_ATTRS.has(k));
  const tabs = [
    ["control", "Control"],
    ["historial", "Historial"],
    ["registro", "Registro"],
    ["atributos", "Atributos"],
  ] as const;

  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={s.name} description={[area, s.id].filter(Boolean).join(" · ")} className="max-w-lg gap-3 max-sm:top-auto max-sm:bottom-0 max-sm:max-h-[92dvh] max-sm:w-full max-sm:translate-y-0 max-sm:rounded-b-none">
        <div className="flex items-center gap-3">
          <span className={cn("grid size-11 shrink-0 place-items-center rounded-full", isOn(s) ? "bg-amber-400 text-black" : "bg-muted text-muted-foreground")}>
            <EntityIcon s={s} className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-lg font-semibold leading-tight wrap-anywhere">{stateText(s, now)}</p>
            <p className="text-xs text-muted-foreground">Cambió {ago(s.changed, now)}</p>
          </div>
          <Button variant="ghost" size="icon-sm"
            onClick={async () => {
              await navigator.clipboard.writeText(s.id);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            
            title="Copiar entity_id"
            aria-label="Copiar entity_id"
          >
            {copied ? <span className="text-[11px]">Copiado</span> : <Copy className="size-4" />}
          </Button>
        </div>
        <nav className="flex gap-1 rounded-lg bg-muted p-1 text-xs" role="tablist">
          {tabs.map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn("flex-1 rounded-md px-2 py-1.5", tab === k ? "bg-background font-medium shadow-sm" : "text-muted-foreground")}>
              {l}
            </button>
          ))}
        </nav>

        {tab === "control" &&
          (d === "camera" ? (
            // eslint-disable-next-line @next/next/no-img-element -- imagen en vivo vía proxy autenticado
            <img src={`/api/casa/camera/${s.id}?t=${Math.floor(now / 5000)}`} alt={s.name} className="aspect-video w-full rounded-lg bg-black object-contain" />
          ) : CONTROLLABLE.has(d) ? (
            <EntityControls s={s} />
          ) : (
            <p className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">Esta entidad solo informa. Mira su historial y su registro en las otras pestañas.</p>
          ))}

        {tab === "historial" && (
          <div className="grid gap-3">
            <div className="flex gap-1">
              {RANGES.map(([h, l]) => (
                <button key={h} onClick={() => setHours(h)} className={cn("rounded-full border px-3 py-1 text-xs", hours === h ? "border-primary bg-primary/10" : "border-border text-muted-foreground")}>
                  {l}
                </button>
              ))}
            </div>
            {hist?.key === histKey ? <HistoryChart series={hist.series} from={hist.from} to={hist.to} /> : <p className="py-8 text-center text-xs text-muted-foreground">Cargando historial…</p>}
          </div>
        )}

        {tab === "registro" &&
          (log?.key === id ? (
            <ul className="grid max-h-80 gap-0 overflow-y-auto text-[13px]">
              {log.rows.map((r, i) => (
                <li key={i} className="flex gap-3 border-b border-border py-2 last:border-0">
                  <span className="w-20 shrink-0 text-[11px] text-muted-foreground tabular-nums">{new Date(r.when).toLocaleString("es-DO", { timeZone: "America/Santo_Domingo", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    {r.message ?? r.state}
                    {(r.context_name || r.context_service) && (
                      <span className="block text-[11px] text-muted-foreground">
                        por {r.context_name ?? `${r.context_domain}.${r.context_service}`}
                        {r.context_user_id ? " (usuario)" : ""}
                      </span>
                    )}
                  </span>
                </li>
              ))}
              {!log.rows.length && <li className="py-6 text-center text-xs text-muted-foreground">Sin movimientos en los últimos 3 días.</li>}
            </ul>
          ) : (
            <p className="py-8 text-center text-xs text-muted-foreground">Cargando registro…</p>
          ))}

        {tab === "atributos" && (
          <dl className="grid max-h-80 grid-cols-[minmax(0,10rem)_1fr] gap-x-3 gap-y-1.5 overflow-y-auto text-[12px]">
            {attrs.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="truncate text-muted-foreground" title={k}>
                  {k}
                </dt>
                <dd className="font-mono text-[11px] wrap-anywhere">{typeof v === "object" ? JSON.stringify(v) : String(v)}</dd>
              </div>
            ))}
            {!attrs.length && <p className="col-span-2 text-xs text-muted-foreground">Sin atributos.</p>}
          </dl>
        )}
      </DialogContent>
    </Dialog>
  );
}
