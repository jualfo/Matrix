"use client";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { Camera, Fan, Lightbulb, Lock, LockOpen, Pause, Play, Power, SkipForward, Thermometer, Tv, Volume2, Zap } from "lucide-react";
import { haCall } from "@/lib/actions/ha";
import { cn } from "@/lib/utils";

type St = { id: string; state: string; name: string; attrs: Record<string, unknown>; changed: string };
type Area = { id: string; name: string; entities: string[] };

const domainOf = (id: string) => id.split(".")[0];
const CONTROL = ["light", "switch", "fan", "input_boolean", "media_player", "climate", "cover", "lock", "alarm_control_panel", "vacuum"];
const ICON: Record<string, React.ComponentType<{ className?: string }>> = { light: Lightbulb, switch: Power, fan: Fan, input_boolean: Power, media_player: Tv, climate: Thermometer, lock: Lock, camera: Camera };
const ago = (iso: string, now: number) => {
  const m = Math.round((now - Date.parse(iso)) / 60000);
  return m < 1 ? "ahora" : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`;
};

export function CasaDashboard() {
  const [data, setData] = useState<{ areas: Area[]; states: St[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"control" | "sensores" | "camaras">("control");
  const [pending, start] = useTransition();
  const [optimistic, setOptimistic] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [now, setNow] = useState(0);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/casa/states", { cache: "no-store" });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "Error");
      setData(j);
      setNow(Date.now());
      setError(null);
      setOptimistic({});
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(() => document.visibilityState === "visible" && void load(), 5000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  const call = (domain: string, service: string, entity: string, extra: Record<string, unknown> = {}, guess?: string) => {
    if (guess) setOptimistic((o) => ({ ...o, [entity]: guess }));
    start(async () => {
      const r = await haCall(domain, service, { entity_id: entity, ...extra });
      if (r?.error) setMsg(r.error);
      setTimeout(load, 700);
    });
  };

  const grouped = useMemo(() => {
    if (!data) return [];
    const pick = (s: St) => {
      const d = domainOf(s.id);
      if (filter === "control") return CONTROL.includes(d);
      if (filter === "camaras") return d === "camera";
      return d === "sensor" || d === "binary_sensor" || d === "weather" || d === "person";
    };
    const byId = new Map(data.states.filter(pick).map((s) => [s.id, s]));
    const used = new Set<string>();
    const out: { name: string; items: St[] }[] = [];
    for (const a of data.areas) {
      const items = a.entities.map((e) => byId.get(e)).filter((x): x is St => !!x);
      items.forEach((i) => used.add(i.id));
      if (items.length) out.push({ name: a.name, items: items.sort((x, y) => x.name.localeCompare(y.name)) });
    }
    const rest = [...byId.values()].filter((s) => !used.has(s.id)).sort((x, y) => x.name.localeCompare(y.name));
    if (rest.length) out.push({ name: "Sin área", items: rest });
    return out;
  }, [data, filter]);

  if (error && !data) return <p className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">{error}</p>;
  if (!data) return <p className="py-16 text-center text-sm text-muted-foreground">Conectando con tu casa…</p>;

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ["control", "Controles"],
            ["sensores", "Sensores"],
            ["camaras", "Cámaras"],
          ] as const
        ).map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} className={cn("rounded-full border px-3 py-1 text-xs", filter === k ? "border-primary bg-primary/10" : "border-border text-muted-foreground")}>
            {l}
          </button>
        ))}
        <span className="ml-auto text-xs text-muted-foreground">{pending ? "Enviando…" : error ? <span className="text-destructive">{error}</span> : "En vivo"}</span>
      </div>
      {msg && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive" onClick={() => setMsg(null)}>
          {msg}
        </p>
      )}
      {grouped.map((g) => (
        <section key={g.name} className="grid grid-cols-1 gap-2 wrap-anywhere">
          <h2 className="text-sm font-semibold">{g.name}</h2>
          <div className={cn("grid min-w-0 gap-2", filter === "camaras" ? "sm:grid-cols-2 lg:grid-cols-3" : "grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))]")}>
            {g.items.map((s) => (
              <EntityCard key={s.id} s={{ ...s, state: optimistic[s.id] ?? s.state }} call={call} now={now} />
            ))}
          </div>
        </section>
      ))}
      {!grouped.length && <p className="py-10 text-center text-sm text-muted-foreground">No hay entidades de este tipo.</p>}
    </div>
  );
}

function EntityCard({ s, call, now }: { s: St; now: number; call: (d: string, sv: string, e: string, x?: Record<string, unknown>, guess?: string) => void }) {
  const d = domainOf(s.id);
  const on = ["on", "playing", "open", "unlocked", "heat", "cool", "auto", "home", "cleaning"].includes(s.state);
  const unavailable = s.state === "unavailable" || s.state === "unknown";
  const Icon = ICON[d] ?? Zap;
  const unit = s.attrs.unit_of_measurement ? ` ${s.attrs.unit_of_measurement}` : "";

  if (d === "camera")
    return (
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {/* eslint-disable-next-line @next/next/no-img-element -- imagen en vivo vía proxy autenticado */}
        <img src={`/api/casa/camera/${s.id}?t=${Math.floor(now / 10000)}`} alt={s.name} className="aspect-video w-full bg-black object-cover" />
        <p className="px-3 py-2 text-xs wrap-anywhere">{s.name}</p>
      </div>
    );

  if (d === "sensor" || d === "binary_sensor" || d === "weather" || d === "person")
    return (
      <div className="flex min-w-0 items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="wrap-anywhere text-[13px]">{s.name}</p>
          <p className="text-[11px] text-muted-foreground">{ago(s.changed, now)}</p>
        </div>
        <span className={cn("max-w-[48%] shrink-0 text-right text-sm font-medium tabular-nums wrap-anywhere", d === "binary_sensor" && on && "text-warning")}>
          {d === "binary_sensor" ? (on ? "Activo" : "Normal") : `${s.state}${unit}`}
        </span>
      </div>
    );

  const toggle = () => {
    if (unavailable) return;
    if (d === "lock") return call("lock", on ? "lock" : "unlock", s.id, {}, on ? "locked" : "unlocked");
    if (d === "media_player" || d === "climate") return call(d, on || s.state === "idle" || s.state === "paused" ? "turn_off" : "turn_on", s.id, {}, on ? "off" : "on");
    if (d === "cover") return call("cover", on ? "close_cover" : "open_cover", s.id);
    if (d === "alarm_control_panel") return;
    call(d, "toggle", s.id, {}, on ? "off" : "on");
  };

  return (
    <div className={cn("grid min-w-0 grid-cols-1 gap-2 rounded-xl border p-3 transition-colors", on ? "border-amber-400/40 bg-amber-400/10" : "border-border bg-card", unavailable && "opacity-50")}>
      <button onClick={toggle} className="flex w-full min-w-0 items-center gap-3 text-left" disabled={unavailable}>
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-full", on ? "bg-amber-400 text-black" : "bg-muted text-muted-foreground")}>
          {d === "lock" ? on ? <LockOpen className="size-4" /> : <Lock className="size-4" /> : <Icon className="size-4" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block wrap-anywhere text-[13px] font-medium">{s.name}</span>
          <span className="block wrap-anywhere text-[11px] text-muted-foreground">
            {unavailable ? "No disponible" : d === "climate" ? `${s.state} · ${String(s.attrs.current_temperature ?? "–")}°` : d === "media_player" ? String(s.attrs.media_title ?? s.state) : s.state === "on" ? "Encendido" : s.state === "off" ? "Apagado" : s.state}
          </span>
        </span>
      </button>
      {d === "light" && on && typeof s.attrs.brightness === "number" && (
        <input type="range" min={1} max={255} defaultValue={s.attrs.brightness as number} onMouseUp={(e) => call("light", "turn_on", s.id, { brightness: Number((e.target as HTMLInputElement).value) })} className="w-full min-w-0 accent-amber-400" aria-label="Brillo" />
      )}
      {d === "media_player" && on && (
        <div className="flex items-center gap-1">
          <button onClick={() => call("media_player", "media_play_pause", s.id)} className="rounded p-1.5 hover:bg-accent" aria-label="Reproducir o pausar">
            {s.state === "playing" ? <Pause className="size-4" /> : <Play className="size-4" />}
          </button>
          <button onClick={() => call("media_player", "media_next_track", s.id)} className="rounded p-1.5 hover:bg-accent" aria-label="Siguiente">
            <SkipForward className="size-4" />
          </button>
          <Volume2 className="ml-1 size-3.5 text-muted-foreground" />
          <input type="range" min={0} max={100} defaultValue={Math.round(Number(s.attrs.volume_level ?? 0.3) * 100)} onMouseUp={(e) => call("media_player", "volume_set", s.id, { volume_level: Number((e.target as HTMLInputElement).value) / 100 })} className="flex-1 accent-amber-400" aria-label="Volumen" />
        </div>
      )}
      {d === "climate" && on && (
        <div className="flex items-center gap-2 text-xs">
          <button onClick={() => call("climate", "set_temperature", s.id, { temperature: Number(s.attrs.temperature ?? 24) - 1 })} className="rounded border border-border px-2 py-0.5">
            −
          </button>
          <span className="tabular-nums">{String(s.attrs.temperature ?? "–")}°</span>
          <button onClick={() => call("climate", "set_temperature", s.id, { temperature: Number(s.attrs.temperature ?? 24) + 1 })} className="rounded border border-border px-2 py-0.5">
            +
          </button>
        </div>
      )}
      {d === "alarm_control_panel" && (
        <div className="flex gap-1 text-xs">
          <button onClick={() => call("alarm_control_panel", "alarm_arm_away", s.id)} className="rounded border border-border px-2 py-1">
            Fuera
          </button>
          <button onClick={() => call("alarm_control_panel", "alarm_arm_home", s.id)} className="rounded border border-border px-2 py-1">
            En casa
          </button>
          <button onClick={() => call("alarm_control_panel", "alarm_disarm", s.id)} className="rounded border border-border px-2 py-1">
            Desarmar
          </button>
        </div>
      )}
    </div>
  );
}
