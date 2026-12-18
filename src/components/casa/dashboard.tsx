"use client";
import { useMemo, useState } from "react";
import { ChevronRight, Lightbulb, Loader2, Search, Thermometer, Tv, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCasa, type St } from "./store";
import { CONTROLLABLE, DOMAIN_LABEL, EntityIcon, domainOf, isOn, quickAction, stateText, unavailable } from "./controls";

const VIEW = {
  control: (d: string) => CONTROLLABLE.has(d) && !["automation", "update", "number", "text", "input_text", "select", "button", "date", "time", "datetime"].includes(d),
  sensores: (d: string) => ["sensor", "binary_sensor", "weather", "person", "device_tracker", "sun"].includes(d),
  camaras: (d: string) => d === "camera",
  todo: () => true,
} as const;
type View = keyof typeof VIEW;
const SKIP = new Set(["zone", "conversation", "tts", "event", "notify", "stt", "wake_word", "ai_task"]);

export function CasaDashboard() {
  const { states, areas, loaded, error, busy, now, open, call } = useCasa();
  const [view, setView] = useState<View>("control");
  const [q, setQ] = useState("");
  const [by, setBy] = useState<"area" | "tipo">("area");

  const groups = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const pick = (s: St) => !SKIP.has(domainOf(s.id)) && VIEW[view](domainOf(s.id)) && (!ql || s.name.toLowerCase().includes(ql) || s.id.includes(ql));
    const shown = states.filter(pick);
    const sort = (a: St, b: St) => a.name.localeCompare(b.name, "es");
    if (by === "tipo") {
      const m = new Map<string, St[]>();
      for (const s of shown) m.set(domainOf(s.id), [...(m.get(domainOf(s.id)) ?? []), s]);
      return [...m.entries()].map(([d, items]) => ({ name: DOMAIN_LABEL[d] ?? d, items: items.sort(sort) })).sort((a, b) => a.name.localeCompare(b.name, "es"));
    }
    const ids = new Map(shown.map((s) => [s.id, s]));
    const used = new Set<string>();
    const out: { name: string; items: St[] }[] = [];
    for (const a of areas) {
      const items = a.entities.map((e) => ids.get(e)).filter((x): x is St => !!x);
      items.forEach((i) => used.add(i.id));
      if (items.length) out.push({ name: a.name, items: items.sort(sort) });
    }
    const rest = shown.filter((s) => !used.has(s.id)).sort(sort);
    if (rest.length) out.push({ name: "Sin área", items: rest });
    return out;
  }, [states, areas, view, q, by]);

  const summary = useMemo(() => {
    const lights = states.filter((s) => domainOf(s.id) === "light" && s.state === "on").length;
    const switches = states.filter((s) => domainOf(s.id) === "switch" && s.state === "on").length;
    const media = states.filter((s) => domainOf(s.id) === "media_player" && s.state === "playing").length;
    const temp = states.find((s) => s.attrs.device_class === "temperature" && domainOf(s.id) === "sensor" && !unavailable(s));
    const updates = states.filter((s) => domainOf(s.id) === "update" && s.state === "on").length;
    return { lights, switches, media, temp, updates };
  }, [states]);

  if (error && !loaded) return <p className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">{error}</p>;
  if (!loaded)
    return (
      <p className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Conectando con tu casa…
      </p>
    );

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat icon={Lightbulb} label="Luces encendidas" value={summary.lights} />
        <Stat icon={Zap} label="Enchufes encendidos" value={summary.switches} />
        <Stat icon={Tv} label="Reproduciendo" value={summary.media} />
        <Stat icon={Thermometer} label={summary.temp?.name ?? "Temperatura"} value={summary.temp ? stateText(summary.temp) : "–"} />
      </div>
      {summary.updates > 0 && (
        <button onClick={() => setView("todo")} className="flex items-center gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-left text-[13px]">
          {summary.updates} {summary.updates === 1 ? "actualización disponible" : "actualizaciones disponibles"} <ChevronRight className="ml-auto size-4" />
        </button>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1 rounded-lg bg-muted p-1 text-xs">
          {(
            [
              ["control", "Controles"],
              ["sensores", "Sensores"],
              ["camaras", "Cámaras"],
              ["todo", "Todo"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} onClick={() => setView(k)} className={cn("rounded-md px-3 py-1.5", view === k ? "bg-background font-medium shadow-sm" : "text-muted-foreground")}>
              {l}
            </button>
          ))}
        </div>
        <label className="relative min-w-0 flex-[1_1_12rem]">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar en la casa…" className="h-9 w-full rounded-lg border border-border bg-background pl-8 pr-3 text-[13px]" />
        </label>
        <select value={by} onChange={(e) => setBy(e.target.value as "area" | "tipo")} className="h-9 rounded-lg border border-border bg-background px-2 text-xs" aria-label="Agrupar">
          <option value="area">Por área</option>
          <option value="tipo">Por tipo</option>
        </select>
        <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className={cn("size-1.5 rounded-full", error ? "bg-destructive" : "bg-success motion-safe:animate-pulse")} />
          {busy ? "Enviando…" : error ? "Sin conexión" : "En vivo"}
        </span>
      </div>

      {groups.map((g) => (
        <section key={g.name} className="grid gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            {g.name}
            <span className="text-[11px] font-normal text-muted-foreground">{g.items.length}</span>
          </h2>
          <div className={cn("grid min-w-0 gap-2", view === "camaras" ? "sm:grid-cols-2 lg:grid-cols-3" : "grid-cols-1 min-[480px]:grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))]")}>
            {g.items.map((s) =>
              domainOf(s.id) === "camera" ? (
                <button key={s.id} onClick={() => open(s.id)} className="overflow-hidden rounded-xl border border-border bg-card text-left">
                  {/* eslint-disable-next-line @next/next/no-img-element -- imagen en vivo vía proxy autenticado */}
                  <img src={`/api/casa/camera/${s.id}?t=${Math.floor(now / 10000)}`} alt={s.name} className="aspect-video w-full bg-black object-cover" />
                  <p className="px-3 py-2 text-xs wrap-anywhere">{s.name}</p>
                </button>
              ) : (
                <Tile key={s.id} s={s} now={now} onOpen={() => open(s.id)} onQuick={() => quickAction(s, call)} />
              ),
            )}
          </div>
        </section>
      ))}
      {!groups.length && <p className="py-10 text-center text-sm text-muted-foreground">{q ? "Nada coincide con la búsqueda." : "No hay entidades de este tipo."}</p>}
    </div>
  );
}

function Stat({ icon: I, label, value }: { icon: React.ComponentType<{ className?: string }>; label: string; value: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-border bg-card p-3">
      <I className="size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <p className="truncate text-[11px] text-muted-foreground">{label}</p>
        <p className="truncate text-base font-semibold tabular-nums">{value}</p>
      </div>
    </div>
  );
}

function Tile({ s, now, onOpen, onQuick }: { s: St; now: number; onOpen: () => void; onQuick: () => boolean }) {
  const on = isOn(s);
  const off = unavailable(s);
  const d = domainOf(s.id);
  const quick = CONTROLLABLE.has(d) && !["select", "input_select", "number", "input_number", "text", "input_text", "update", "vacuum", "alarm_control_panel", "timer", "counter", "input_datetime"].includes(d);
  return (
    <div className={cn("flex min-w-0 items-center gap-2.5 rounded-xl border p-2.5 transition-colors", on ? "border-amber-400/40 bg-amber-400/10" : "border-border bg-card", off && "opacity-55")}>
      <button
        onClick={() => (quick && !off ? onQuick() || onOpen() : onOpen())}
        className={cn("grid size-10 shrink-0 place-items-center rounded-full", on ? "bg-amber-400 text-black" : "bg-muted text-muted-foreground", quick && !off && "active:scale-95")}
        aria-label={quick ? `${on ? "Apagar" : "Encender"} ${s.name}` : `Abrir ${s.name}`}
      >
        <EntityIcon s={s} className="size-[18px]" />
      </button>
      <button onClick={onOpen} className="min-w-0 flex-1 text-left">
        <span className="line-clamp-2 text-[13px] font-medium leading-snug">{s.name}</span>
        <span className="block truncate text-[11px] text-muted-foreground">{off ? "No disponible" : stateText(s, now)}</span>
      </button>
    </div>
  );
}
