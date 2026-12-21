"use client";
import { ColorPicker } from "@/components/arc/color-picker/color-picker";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import {
  AirVent,
  AlarmClock,
  Bell,
  BellRing,
  Blinds,
  Bot,
  CalendarClock,
  Camera,
  CircleDot,
  CloudSun,
  Cpu,
  DoorOpen,
  Download,
  Droplets,
  Fan,
  Gauge,
  Hash,
  Home,
  Lightbulb,
  ListTodo,
  Lock,
  LockOpen,
  MapPin,
  Mic,
  Minus,
  MousePointerClick,
  Music,
  Pause,
  Play,
  Plus,
  Power,
  Radio,
  RotateCcw,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Square,
  Thermometer,
  TimerReset,
  ToggleLeft,
  Tv,
  Type,
  User,
  Volume2,
  VolumeX,
  Waves,
  Wifi,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { NowPlaying } from "@/components/arc/now-playing/now-playing";
import { useCasa, type St } from "./store";

export const domainOf = (id: string) => id.split(".")[0];

export const DOMAIN_LABEL: Record<string, string> = {
  light: "Luces",
  switch: "Interruptores",
  fan: "Ventiladores",
  climate: "Clima",
  cover: "Persianas y puertas",
  lock: "Cerraduras",
  media_player: "Reproductores",
  remote: "Mandos",
  camera: "Cámaras",
  sensor: "Sensores",
  binary_sensor: "Sensores binarios",
  person: "Personas",
  device_tracker: "Rastreo",
  automation: "Automatizaciones",
  script: "Scripts",
  scene: "Escenas",
  button: "Botones",
  select: "Selectores",
  number: "Números",
  text: "Textos",
  update: "Actualizaciones",
  weather: "Clima exterior",
  todo: "Listas",
  vacuum: "Aspiradoras",
  alarm_control_panel: "Alarmas",
  input_boolean: "Ayudantes (sí/no)",
  input_number: "Ayudantes (número)",
  input_select: "Ayudantes (lista)",
  input_text: "Ayudantes (texto)",
  input_datetime: "Ayudantes (fecha)",
  input_button: "Ayudantes (botón)",
  timer: "Temporizadores",
  counter: "Contadores",
  siren: "Sirenas",
  valve: "Válvulas",
  humidifier: "Humidificadores",
  water_heater: "Calentadores",
  lawn_mower: "Cortacésped",
  zone: "Zonas",
  sun: "Sol",
  conversation: "Asistentes",
  tts: "Voz (TTS)",
  notify: "Notificaciones",
  event: "Eventos",
  image: "Imágenes",
  date: "Fechas",
  time: "Horas",
  datetime: "Fecha y hora",
  assist_satellite: "Satélites de voz",
};

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  light: Lightbulb,
  switch: Power,
  fan: Fan,
  climate: Thermometer,
  cover: Blinds,
  lock: Lock,
  media_player: Tv,
  remote: Radio,
  camera: Camera,
  sensor: Gauge,
  binary_sensor: CircleDot,
  person: User,
  device_tracker: MapPin,
  automation: Bot,
  script: ScrollText,
  scene: Sparkles,
  button: MousePointerClick,
  input_button: MousePointerClick,
  select: ToggleLeft,
  input_select: ToggleLeft,
  number: Hash,
  input_number: Hash,
  text: Type,
  input_text: Type,
  update: Download,
  weather: CloudSun,
  todo: ListTodo,
  vacuum: Waves,
  alarm_control_panel: ShieldCheck,
  input_boolean: ToggleLeft,
  input_datetime: CalendarClock,
  timer: AlarmClock,
  counter: Hash,
  siren: BellRing,
  valve: Droplets,
  humidifier: Droplets,
  water_heater: Thermometer,
  zone: Home,
  conversation: Mic,
  tts: Volume2,
  notify: Bell,
  assist_satellite: Mic,
  sun: CloudSun,
};

/** Icono por clase de dispositivo cuando la entidad no trae uno propio. */
export function EntityIcon({ s, className }: { s: St; className?: string }) {
  const d = domainOf(s.id);
  const dc = String(s.attrs.device_class ?? "");
  let I = ICONS[d] ?? Zap;
  if (d === "lock" && s.state === "unlocked") I = LockOpen;
  if (d === "sensor" && dc === "temperature") I = Thermometer;
  if (d === "sensor" && dc === "humidity") I = Droplets;
  if ((d === "sensor" && (dc === "power" || dc === "energy" || dc === "voltage" || dc === "current")) || dc === "battery") I = Zap;
  if (d === "binary_sensor" && (dc === "door" || dc === "opening" || dc === "window")) I = DoorOpen;
  if (d === "binary_sensor" && dc === "connectivity") I = Wifi;
  if (d === "sensor" && dc === "signal_strength") I = Wifi;
  if (d === "switch" && dc === "outlet") I = Power;
  if (d === "climate" && s.state === "cool") I = AirVent;
  if (d === "update") I = Download;
  if (d === "sensor" && /cpu|processor/i.test(s.id)) I = Cpu;
  if (d === "media_player" && /alexa|echo|speaker|spotify/i.test(s.id + String(s.attrs.friendly_name))) I = Music;
  return <I className={className} />;
}

const ON_STATES = new Set(["on", "playing", "open", "opening", "unlocked", "heat", "cool", "heat_cool", "auto", "dry", "fan_only", "home", "cleaning", "active", "armed_away", "armed_home", "armed_night", "triggered", "mowing"]);
export const isOn = (s: St) => ON_STATES.has(s.state) || (domainOf(s.id) === "update" && s.state === "on");
export const unavailable = (s: St) => s.state === "unavailable" || s.state === "unknown";

export const STATE_ES: Record<string, string> = {
  on: "Encendido",
  off: "Apagado",
  unavailable: "No disponible",
  unknown: "Desconocido",
  playing: "Reproduciendo",
  paused: "En pausa",
  idle: "Inactivo",
  standby: "En espera",
  buffering: "Cargando",
  open: "Abierto",
  closed: "Cerrado",
  opening: "Abriendo",
  closing: "Cerrando",
  locked: "Cerrada",
  unlocked: "Abierta",
  locking: "Cerrando",
  unlocking: "Abriendo",
  jammed: "Atascada",
  home: "En casa",
  not_home: "Fuera",
  heat: "Calor",
  cool: "Frío",
  heat_cool: "Calor/frío",
  auto: "Automático",
  dry: "Deshumidificar",
  fan_only: "Solo ventilador",
  cleaning: "Limpiando",
  docked: "En la base",
  returning: "Volviendo",
  disarmed: "Desarmada",
  armed_away: "Armada (fuera)",
  armed_home: "Armada (en casa)",
  armed_night: "Armada (noche)",
  triggered: "¡Disparada!",
  above_horizon: "De día",
  below_horizon: "De noche",
  active: "Activo",
  sunny: "Soleado",
  "clear-night": "Despejado",
  cloudy: "Nublado",
  partlycloudy: "Parcialmente nublado",
  rainy: "Lluvia",
  pouring: "Aguacero",
  lightning: "Tormenta",
  "lightning-rainy": "Tormenta con lluvia",
  windy: "Viento",
  fog: "Niebla",
};

const BINARY_ES: Record<string, [string, string]> = {
  door: ["Abierta", "Cerrada"],
  window: ["Abierta", "Cerrada"],
  opening: ["Abierto", "Cerrado"],
  motion: ["Movimiento", "Sin movimiento"],
  occupancy: ["Ocupado", "Libre"],
  presence: ["Presente", "Ausente"],
  connectivity: ["Conectado", "Desconectado"],
  problem: ["Problema", "Correcto"],
  battery: ["Batería baja", "Batería bien"],
  moisture: ["Mojado", "Seco"],
  smoke: ["¡Humo!", "Sin humo"],
  plug: ["Enchufado", "Desenchufado"],
  power: ["Con corriente", "Sin corriente"],
  update: ["Actualización disponible", "Al día"],
  running: ["En marcha", "Parado"],
};

export function stateText(s: St, now?: number): string {
  const d = domainOf(s.id);
  const unit = s.attrs.unit_of_measurement ? ` ${String(s.attrs.unit_of_measurement)}` : "";
  if (d === "binary_sensor" && !unavailable(s)) {
    const pair = BINARY_ES[String(s.attrs.device_class ?? "")];
    return pair ? (s.state === "on" ? pair[0] : pair[1]) : s.state === "on" ? "Activo" : "Normal";
  }
  if (d === "sensor" && !unavailable(s)) {
    const n = Number(s.state);
    if (s.attrs.device_class === "timestamp") return new Date(s.state).toLocaleString("es-DO", { timeZone: "America/Santo_Domingo", dateStyle: "short", timeStyle: "short" });
    if (Number.isFinite(n) && s.state.trim() !== "") return `${Math.abs(n) >= 100 ? Math.round(n).toLocaleString("es-DO") : Number(n.toFixed(2)).toLocaleString("es-DO")}${unit}`;
    return `${s.state}${unit}`;
  }
  if (d === "climate" && !unavailable(s)) return `${STATE_ES[s.state] ?? s.state}${s.attrs.current_temperature != null ? ` · ${String(s.attrs.current_temperature)}°` : ""}`;
  if (d === "media_player" && s.attrs.media_title && (s.state === "playing" || s.state === "paused")) return String(s.attrs.media_title);
  if (d === "light" && s.state === "on" && typeof s.attrs.brightness === "number") return `${Math.round((s.attrs.brightness / 255) * 100)} %`;
  if (d === "cover" && typeof s.attrs.current_position === "number" && s.state === "open") return `Abierto ${s.attrs.current_position} %`;
  if (d === "update") return s.state === "on" ? `Nueva: ${String(s.attrs.latest_version ?? "")}` : "Al día";
  if ((d === "automation" || d === "script") && s.attrs.last_triggered && now) return `${STATE_ES[s.state] ?? s.state} · ${ago(String(s.attrs.last_triggered), now)}`;
  if (d === "scene" || d === "button" || d === "input_button") return unavailable(s) ? "No disponible" : s.state && s.state !== "unknown" ? `Última vez ${now ? ago(s.state, now) : ""}` : "Nunca";
  if (d === "number" || d === "input_number") return `${s.state}${unit}`;
  return STATE_ES[s.state] ?? `${s.state}${unit}`;
}

export const ago = (iso: string, now: number) => {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const m = Math.round((now - t) / 60000);
  return m < 1 ? "ahora" : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`;
};

/** Acción principal al tocar el icono de un mosaico. Devuelve false si la entidad no tiene acción rápida. */
export function quickAction(s: St, call: ReturnType<typeof useCasa>["call"]): boolean {
  const d = domainOf(s.id);
  if (unavailable(s)) return false;
  const on = isOn(s);
  const e = { entity_id: s.id };
  switch (d) {
    case "light":
    case "switch":
    case "fan":
    case "input_boolean":
    case "siren":
    case "humidifier":
    case "automation":
      void call(d, "toggle", e, { guess: on ? "off" : "on" });
      return true;
    case "media_player":
      void call(d, s.state === "off" || s.state === "standby" ? "turn_on" : "media_play_pause", e);
      return true;
    case "scene":
    case "script":
      void call(d, "turn_on", e);
      return true;
    case "button":
    case "input_button":
      void call(d, "press", e);
      return true;
    case "cover":
      void call(d, on ? "close_cover" : "open_cover", e, on ? {} : { confirm: `¿Abrir «${s.name}»?` });
      return true;
    case "lock":
      void call(d, s.state === "locked" ? "unlock" : "lock", e, s.state === "locked" ? { confirm: `¿Abrir la cerradura «${s.name}»?`, guess: "unlocking" } : { guess: "locking" });
      return true;
    case "climate":
    case "water_heater":
      void call(d, s.state === "off" ? "turn_on" : "turn_off", e);
      return true;
    default:
      return false;
  }
}

/** Dominios con controles en la ficha (el resto solo informa). */
export const CONTROLLABLE = new Set(["light", "switch", "input_boolean", "siren", "remote", "fan", "climate", "water_heater", "cover", "valve", "lock", "media_player", "select", "input_select", "number", "input_number", "text", "input_text", "input_datetime", "datetime", "date", "time", "button", "input_button", "scene", "script", "automation", "update", "vacuum", "lawn_mower", "alarm_control_panel", "timer", "counter", "humidifier"]);

// ─── Controles completos por dominio ─────────────────────────────

const btn = "inline-flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-lg border border-border px-3 text-[13px] hover:bg-accent disabled:opacity-50";
const iconBtn = "grid size-11 place-items-center rounded-full border border-border hover:bg-accent disabled:opacity-50";

function Slider({ label, value, min, max, step = 1, unit = "", onCommit }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onCommit: (v: number) => void }) {
  const [v, setV] = useState(value);
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    setV(value);
  }
  return (
    <label className="grid gap-1.5">
      <span className="flex items-center justify-between text-xs text-muted-foreground">
        {label}
        <span className="font-medium text-foreground tabular-nums">
          {Number(v.toFixed(2))}
          {unit}
        </span>
      </span>
      <input type="range" min={min} max={max} step={step} value={v} onChange={(e) => setV(Number(e.target.value))} aria-label={label} onPointerUp={e => onCommit(e.currentTarget.valueAsNumber)} onPointerCancel={() => setV(value)} onKeyUp={e => { if (e.currentTarget.valueAsNumber !== value) onCommit(e.currentTarget.valueAsNumber); }} className="h-10 w-full touch-pan-y accent-[var(--brand,#22c55e)]" />
    </label>
  );
}

function Choice({ label, value, options, onChange, render }: { label: string; value: string; options: string[]; onChange: (v: string) => void; render?: (o: string) => string }) {
  return (
    <label className="grid gap-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="h-9 rounded-lg border border-border bg-background px-2 text-[13px]">
        {!options.includes(value) && <option value={value}>{render ? render(value) : value}</option>}
        {options.map((o) => (
          <option key={o} value={o}>
            {render ? render(o) : o}
          </option>
        ))}
      </select>
    </label>
  );
}

function TextSet({ label, value, onSet, type = "text", placeholder }: { label: string; value: string; onSet: (v: string) => void; type?: string; placeholder?: string }) {
  const [v, setV] = useState(value);
  return (
    <form
      className="grid gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        onSet(v);
      }}
    >
      <span className="text-xs text-muted-foreground">{label}</span>
      <div className="flex gap-2">
        <input type={type} value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-[13px]" />
        <button className={btn}>Aplicar</button>
      </div>
    </form>
  );
}

const hvac = (m: string) => STATE_ES[m] ?? m;

function LightColor({ initial, apply }: { initial: string; apply: (rgb: number[]) => void }) {
  const [color, setColor] = useState(initial);
  return <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
    <ColorPicker label="Color" value={color}
      defaultSwatches={["#ff9652", "#ffda95", "#ffffff", "#7dd3fc", "#a78bfa", "#fb7185"].map(hex => ({ id: hex, color: hex }))} onValueChange={hex => setColor(hex.slice(0, 7))} />
    <Button type="button" variant="outline" disabled={color.toLowerCase() === initial.toLowerCase()}
      onClick={() => apply([1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)))}>Aplicar</Button>
  </div>;
}

const BLANK_ART = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'/%3E";

/** Posición de lo que suena: la última que dio Home Assistant más lo que ha pasado si sigue sonando. */
function mediaPosition(a: Record<string, unknown>, playing: boolean, now: number) {
  const base = typeof a.media_position === "number" ? a.media_position : 0;
  const at = typeof a.media_position_updated_at === "string" ? Date.parse(a.media_position_updated_at) : NaN;
  return playing && Number.isFinite(at) && now > at ? base + (now - at) / 1000 : base;
}

export function EntityControls({ s }: { s: St }) {
  const { call, now } = useCasa();
  const d = domainOf(s.id);
  const a = s.attrs;
  const e = { entity_id: s.id };
  const off = unavailable(s);
  const on = isOn(s);
  const list = (k: string) => (Array.isArray(a[k]) ? (a[k] as unknown[]).map(String) : []);
  // Un reproductor en pausa o inactivo sigue encendido.
  const powered = d === "media_player" ? !["off", "standby"].includes(s.state) : on;
  const power = (domain = d) => (
    <button className={cn(btn, "h-11 w-full text-sm", powered && "border-amber-400/50 bg-amber-400/15")} disabled={off} onClick={() => call(domain, powered ? "turn_off" : "turn_on", e, { guess: powered ? "off" : "on" })}>
      <Power className="size-4" /> {powered ? "Apagar" : "Encender"}
    </button>
  );

  if (off) return <p className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">La entidad no está disponible ahora mismo.</p>;

  switch (d) {
    case "light": {
      const modes = list("supported_color_modes");
      const color = modes.some((m) => ["hs", "rgb", "rgbw", "rgbww", "xy"].includes(m));
      const ct = modes.includes("color_temp");
      return (
        <div className="grid gap-4">
          {power()}
          {on && modes.some((m) => m !== "onoff") && <Slider label="Brillo" unit=" %" value={Math.round((Number(a.brightness ?? 255) / 255) * 100)} min={1} max={100} onCommit={(v) => call("light", "turn_on", { ...e, brightness_pct: v })} />}
          {on && ct && (
            <Slider
              label="Temperatura de color"
              unit=" K"
              value={Number(a.color_temp_kelvin ?? a.min_color_temp_kelvin ?? 3000)}
              min={Number(a.min_color_temp_kelvin ?? 2000)}
              max={Number(a.max_color_temp_kelvin ?? 6500)}
              step={50}
              onCommit={(v) => call("light", "turn_on", { ...e, color_temp_kelvin: v })}
            />
          )}
          {on && color && (
            <LightColor key={s.id + String(a.rgb_color)}
              initial={Array.isArray(a.rgb_color) ? `#${(a.rgb_color as number[]).map(x => x.toString(16).padStart(2, "0")).join("")}` : "#ffffff"}
              apply={rgb_color => call("light", "turn_on", { ...e, rgb_color })} />
          )}
          {on && list("effect_list").length > 0 && <Choice label="Efecto" value={String(a.effect ?? "")} options={list("effect_list")} onChange={(v) => call("light", "turn_on", { ...e, effect: v })} />}
        </div>
      );
    }
    case "switch":
    case "input_boolean":
    case "siren":
    case "remote":
      return power();
    case "fan":
      return (
        <div className="grid gap-4">
          {power()}
          {on && a.percentage != null && <Slider label="Velocidad" unit=" %" value={Number(a.percentage)} min={0} max={100} step={Number(a.percentage_step ?? 1)} onCommit={(v) => call("fan", "set_percentage", { ...e, percentage: v })} />}
          {list("preset_modes").length > 0 && <Choice label="Modo" value={String(a.preset_mode ?? "")} options={list("preset_modes")} onChange={(v) => call("fan", "set_preset_mode", { ...e, preset_mode: v })} />}
          {a.oscillating != null && (
            <button className={btn} onClick={() => call("fan", "oscillate", { ...e, oscillating: !a.oscillating })}>
              Oscilación: {a.oscillating ? "sí" : "no"}
            </button>
          )}
        </div>
      );
    case "climate":
    case "water_heater": {
      const target = Number(a.temperature ?? a.target_temp_high ?? 24);
      const step = Number(a.target_temp_step ?? (a.temperature_unit === "°F" ? 1 : 0.5));
      return (
        <div className="grid gap-4">
          <div className="flex items-center justify-center gap-5">
            <button className={iconBtn} onClick={() => call(d, "set_temperature", { ...e, temperature: target - step })} aria-label="Bajar temperatura">
              <Minus className="size-4" />
            </button>
            <div className="text-center">
              <p className="text-4xl font-semibold tabular-nums">{Number.isFinite(target) ? target : "–"}°</p>
              <p className="text-xs text-muted-foreground">Ahora {String(a.current_temperature ?? "–")}°</p>
            </div>
            <button className={iconBtn} onClick={() => call(d, "set_temperature", { ...e, temperature: target + step })} aria-label="Subir temperatura">
              <Plus className="size-4" />
            </button>
          </div>
          {list("hvac_modes").length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {list("hvac_modes").map((m) => (
                <button key={m} onClick={() => call("climate", "set_hvac_mode", { ...e, hvac_mode: m }, { guess: m })} className={cn(btn, "h-8 px-2.5 text-xs", s.state === m && "border-primary bg-primary/10")}>
                  {hvac(m)}
                </button>
              ))}
            </div>
          )}
          {list("fan_modes").length > 0 && <Choice label="Ventilador" value={String(a.fan_mode ?? "")} options={list("fan_modes")} onChange={(v) => call("climate", "set_fan_mode", { ...e, fan_mode: v })} />}
          {list("preset_modes").length > 0 && <Choice label="Preajuste" value={String(a.preset_mode ?? "")} options={list("preset_modes")} onChange={(v) => call("climate", "set_preset_mode", { ...e, preset_mode: v })} />}
          {list("swing_modes").length > 0 && <Choice label="Oscilación" value={String(a.swing_mode ?? "")} options={list("swing_modes")} onChange={(v) => call("climate", "set_swing_mode", { ...e, swing_mode: v })} />}
          {d === "water_heater" && list("operation_list").length > 0 && <Choice label="Modo" value={String(a.operation_mode ?? "")} options={list("operation_list")} onChange={(v) => call("water_heater", "set_operation_mode", { ...e, operation_mode: v })} />}
        </div>
      );
    }
    case "cover":
    case "valve": {
      const open = d === "cover" ? "open_cover" : "open_valve";
      const close = d === "cover" ? "close_cover" : "close_valve";
      const stop = d === "cover" ? "stop_cover" : "stop_valve";
      return (
        <div className="grid gap-4">
          <div className="grid grid-cols-3 gap-2">
            <button className={btn} onClick={() => call(d, open, e, { confirm: `¿Abrir «${s.name}»?` })}>
              Abrir
            </button>
            <button className={btn} onClick={() => call(d, stop, e)}>
              <Square className="size-3.5" /> Parar
            </button>
            <button className={btn} onClick={() => call(d, close, e)}>
              Cerrar
            </button>
          </div>
          {typeof a.current_position === "number" && <Slider label="Posición" unit=" %" value={a.current_position} min={0} max={100} onCommit={(v) => call(d, d === "cover" ? "set_cover_position" : "set_valve_position", { ...e, position: v })} />}
          {typeof a.current_tilt_position === "number" && <Slider label="Inclinación" unit=" %" value={a.current_tilt_position} min={0} max={100} onCommit={(v) => call("cover", "set_cover_tilt_position", { ...e, tilt_position: v })} />}
        </div>
      );
    }
    case "lock":
      return (
        <div className="grid grid-cols-2 gap-2">
          <button className={cn(btn, "h-11")} onClick={() => call("lock", "lock", e, { guess: "locking" })}>
            <Lock className="size-4" /> Cerrar
          </button>
          <button className={cn(btn, "h-11")} onClick={() => call("lock", "unlock", e, { confirm: `¿Abrir la cerradura «${s.name}»?`, guess: "unlocking" })}>
            <LockOpen className="size-4" /> Abrir
          </button>
        </div>
      );
    case "media_player": {
      const vol = Math.round(Number(a.volume_level ?? 0) * 100);
      const pic = typeof a.entity_picture === "string" && a.entity_picture.startsWith("/") ? `/api/casa/image?path=${encodeURIComponent(a.entity_picture)}` : null;
      return (
        <div className="grid gap-4">
          {/* Lo que suena, como el resto de la música de Matrix: el bloque Pro «Now playing». */}
          <NowPlaying
            dock
            className="justify-items-center"
            label={`Sonando en ${s.name}`}
            tracks={[{ id: `${s.id}:${String(a.media_title ?? "")}`, title: String(a.media_title || (s.state === "off" ? "Apagado" : "Nada sonando")), artist: [a.media_artist, a.media_album_name, a.app_name].filter(Boolean).map(String).join(" · ") || s.name, duration: Number(a.media_duration) || 3600, artwork: pic ?? BLANK_ART, artworkAlt: String(a.media_title ?? "") }]}
            index={0}
            playing={s.state === "playing"}
            currentTime={mediaPosition(a, s.state === "playing", now)}
            onPlayingChange={(play) => call("media_player", play ? "media_play" : "media_pause", e)}
            onSeek={(sec) => call("media_player", "media_seek", { ...e, seek_position: Math.round(sec) })}
            onSkip={(direction, auto) => {
              if (!auto) call("media_player", direction > 0 ? "media_next_track" : "media_previous_track", e);
            }}
          />
          <div className="flex items-end gap-2">
            <button className={iconBtn} onClick={() => call("media_player", "volume_mute", { ...e, is_volume_muted: !a.is_volume_muted })} aria-label={a.is_volume_muted ? "Quitar silencio" : "Silenciar"}>
              {a.is_volume_muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </button>
            <div className="flex-1">
              <Slider label="Volumen" unit=" %" value={vol} min={0} max={100} onCommit={(v) => call("media_player", "volume_set", { ...e, volume_level: v / 100 })} />
            </div>
          </div>
          {list("source_list").length > 0 && <Choice label="Fuente" value={String(a.source ?? "")} options={list("source_list")} onChange={(v) => call("media_player", "select_source", { ...e, source: v })} />}
          {list("sound_mode_list").length > 0 && <Choice label="Modo de sonido" value={String(a.sound_mode ?? "")} options={list("sound_mode_list")} onChange={(v) => call("media_player", "select_sound_mode", { ...e, sound_mode: v })} />}
          {power()}
        </div>
      );
    }
    case "select":
    case "input_select":
      return <Choice label="Opción" value={s.state} options={list("options")} onChange={(v) => call(d, "select_option", { ...e, option: v }, { guess: v })} />;
    case "number":
    case "input_number": {
      const min = Number(a.min ?? 0);
      const max = Number(a.max ?? 100);
      const step = Number(a.step ?? 1);
      return a.mode === "box" || max - min > 1000 ? (
        <TextSet label="Valor" type="number" value={s.state} onSet={(v) => call(d, "set_value", { ...e, value: Number(v) })} />
      ) : (
        <Slider label="Valor" unit={a.unit_of_measurement ? ` ${String(a.unit_of_measurement)}` : ""} value={Number(s.state)} min={min} max={max} step={step} onCommit={(v) => call(d, "set_value", { ...e, value: v })} />
      );
    }
    case "text":
    case "input_text":
      return <TextSet label="Texto" value={s.state} onSet={(v) => call(d, "set_value", { ...e, value: v })} />;
    case "input_datetime":
    case "datetime":
    case "date":
    case "time": {
      const hasDate = d === "date" || d === "datetime" || (d === "input_datetime" && a.has_date !== false);
      const hasTime = d === "time" || d === "datetime" || (d === "input_datetime" && a.has_time !== false);
      const type = hasDate && hasTime ? "datetime-local" : hasDate ? "date" : "time";
      const value = d === "datetime" ? s.state.slice(0, 16) : s.state.replace(" ", "T").slice(0, type === "time" ? 5 : 16);
      return (
        <TextSet
          label="Valor"
          type={type}
          value={value}
          onSet={(v) =>
            d === "input_datetime"
              ? call(d, "set_datetime", { ...e, ...(hasDate && hasTime ? { datetime: v.replace("T", " ") } : hasDate ? { date: v } : { time: v }) })
              : call(d, "set_value", { ...e, [d === "date" ? "date" : d === "time" ? "time" : "datetime"]: v })
          }
        />
      );
    }
    case "button":
    case "input_button":
      return (
        <button className={cn(btn, "h-11 w-full")} onClick={() => call(d, "press", e)}>
          <MousePointerClick className="size-4" /> Pulsar
        </button>
      );
    case "scene":
    case "script":
      return (
        <div className="grid gap-2">
          <button className={cn(btn, "h-11 w-full")} onClick={() => call(d, "turn_on", e)}>
            <Play className="size-4" /> {d === "scene" ? "Activar escena" : "Ejecutar script"}
          </button>
          {d === "script" && on && (
            <button className={btn} onClick={() => call("script", "turn_off", e)}>
              <Square className="size-3.5" /> Detener
            </button>
          )}
        </div>
      );
    case "automation":
      return (
        <div className="grid grid-cols-2 gap-2">
          <button className={cn(btn, on && "border-success/50 bg-success/10")} onClick={() => call("automation", on ? "turn_off" : "turn_on", e, { guess: on ? "off" : "on" })}>
            <Power className="size-4" /> {on ? "Desactivar" : "Activar"}
          </button>
          <button className={btn} onClick={() => call("automation", "trigger", { ...e, skip_condition: true })}>
            <Play className="size-4" /> Ejecutar ahora
          </button>
        </div>
      );
    case "update":
      return (
        <div className="grid gap-2 text-[13px]">
          <p>
            Instalada <b>{String(a.installed_version ?? "–")}</b> · Disponible <b>{String(a.latest_version ?? "–")}</b>
          </p>
          {typeof a.release_url === "string" && (
            <a href={a.release_url} target="_blank" rel="noreferrer" className="text-xs underline">
              Notas de la versión
            </a>
          )}
          {s.state === "on" && (
            <button className={cn(btn, "h-11")} onClick={() => call("update", "install", { ...e, backup: true }, { confirm: `¿Instalar ${String(a.title ?? s.name)} ${String(a.latest_version ?? "")}? Se hará una copia de seguridad antes si la integración lo permite.` })}>
              <Download className="size-4" /> Instalar actualización
            </button>
          )}
          {a.in_progress === true && <p className="text-xs text-muted-foreground">Instalando…</p>}
        </div>
      );
    case "vacuum":
    case "lawn_mower": {
      const go = d === "vacuum" ? "start" : "start_mowing";
      const dock = d === "vacuum" ? "return_to_base" : "dock";
      return (
        <div className="grid grid-cols-3 gap-2">
          <button className={btn} onClick={() => call(d, go, e)}>
            <Play className="size-4" /> Empezar
          </button>
          <button className={btn} onClick={() => call(d, "pause", e)}>
            <Pause className="size-4" /> Pausa
          </button>
          <button className={btn} onClick={() => call(d, dock, e)}>
            <Home className="size-4" /> Base
          </button>
          {d === "vacuum" && (
            <button className={btn} onClick={() => call("vacuum", "locate", e)}>
              <MapPin className="size-4" /> Localizar
            </button>
          )}
          {d === "vacuum" && list("fan_speed_list").length > 0 && (
            <div className="col-span-3">
              <Choice label="Potencia" value={String(a.fan_speed ?? "")} options={list("fan_speed_list")} onChange={(v) => call("vacuum", "set_fan_speed", { ...e, fan_speed: v })} />
            </div>
          )}
        </div>
      );
    }
    case "alarm_control_panel":
      return <AlarmControls s={s} />;
    case "timer":
      return (
        <div className="grid grid-cols-3 gap-2">
          <button className={btn} onClick={() => call("timer", "start", e)}>
            <Play className="size-4" /> Iniciar
          </button>
          <button className={btn} onClick={() => call("timer", "pause", e)}>
            <Pause className="size-4" /> Pausar
          </button>
          <button className={btn} onClick={() => call("timer", "cancel", e)}>
            <TimerReset className="size-4" /> Cancelar
          </button>
        </div>
      );
    case "counter":
      return (
        <div className="grid grid-cols-3 gap-2">
          <button className={btn} onClick={() => call("counter", "decrement", e)}>
            <Minus className="size-4" />
          </button>
          <button className={btn} onClick={() => call("counter", "reset", e)}>
            <RotateCcw className="size-4" />
          </button>
          <button className={btn} onClick={() => call("counter", "increment", e)}>
            <Plus className="size-4" />
          </button>
        </div>
      );
    case "humidifier":
      return (
        <div className="grid gap-4">
          {power()}
          {a.humidity != null && <Slider label="Humedad" unit=" %" value={Number(a.humidity)} min={Number(a.min_humidity ?? 0)} max={Number(a.max_humidity ?? 100)} onCommit={(v) => call("humidifier", "set_humidity", { ...e, humidity: v })} />}
          {list("available_modes").length > 0 && <Choice label="Modo" value={String(a.mode ?? "")} options={list("available_modes")} onChange={(v) => call("humidifier", "set_mode", { ...e, mode: v })} />}
        </div>
      );
    case "camera":
      return null;
    default:
      return null;
  }
}

function AlarmControls({ s }: { s: St }) {
  const { call } = useCasa();
  const [code, setCode] = useState("");
  const e = { entity_id: s.id, ...(code ? { code } : {}) };
  return (
    <div className="grid gap-3">
      {s.attrs.code_format != null && (
        <input value={code} onChange={(ev) => setCode(ev.target.value)} inputMode="numeric" autoComplete="off" placeholder="Código" className="h-10 rounded-lg border border-border bg-background px-3 text-center tracking-[0.4em]" aria-label="Código de la alarma" />
      )}
      <div className="grid grid-cols-2 gap-2">
        <button className={btn} onClick={() => call("alarm_control_panel", "alarm_arm_away", e)}>
          Armar (fuera)
        </button>
        <button className={btn} onClick={() => call("alarm_control_panel", "alarm_arm_home", e)}>
          Armar (en casa)
        </button>
        <button className={btn} onClick={() => call("alarm_control_panel", "alarm_arm_night", e)}>
          Armar (noche)
        </button>
        <button className={btn} onClick={() => call("alarm_control_panel", "alarm_disarm", e, { confirm: "¿Desarmar la alarma?" })}>
          Desarmar
        </button>
      </div>
    </div>
  );
}
