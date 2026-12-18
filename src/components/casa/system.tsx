"use client";
import { useState, useTransition } from "react";
import { Archive, CheckCircle2, Download, ExternalLink, Loader2, Power, RefreshCw } from "lucide-react";
import { haCheckConfig } from "@/lib/actions/ha";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useCasa } from "./store";

const RELOADS: [string, string, string][] = [
  ["automation", "reload", "Automatizaciones"],
  ["script", "reload", "Scripts"],
  ["scene", "reload", "Escenas"],
  ["homeassistant", "reload_core_config", "Configuración general"],
  ["input_boolean", "reload", "Ayudantes"],
  ["template", "reload", "Plantillas"],
  ["group", "reload", "Grupos"],
  ["zone", "reload", "Zonas"],
];

const LINKS: [string, string][] = [
  ["Integraciones", "/config/integrations"],
  ["Dispositivos", "/config/devices/dashboard"],
  ["Ayudantes", "/config/helpers"],
  ["Áreas y zonas", "/config/areas/dashboard"],
  ["Complementos", "/hassio/dashboard"],
  ["Usuarios", "/config/users"],
  ["Copias de seguridad", "/config/backup"],
  ["Paneles", "/config/lovelace/dashboards"],
];

export function SystemPanel({ info, log }: { info: { name: string; version: string; timeZone: string; url: string }; log: string[] }) {
  const { states, call, open, setMessage, loaded } = useCasa();
  const [pending, start] = useTransition();
  const [filter, setFilter] = useState<"all" | "error" | "warning">("error");
  const updates = states.filter((s) => s.id.startsWith("update.")).sort((a, b) => Number(b.state === "on") - Number(a.state === "on") || a.name.localeCompare(b.name, "es"));
  const pendingUpdates = updates.filter((u) => u.state === "on");
  const shown = log.filter((l) => filter === "all" || (filter === "error" ? /\b(ERROR|CRITICAL)\b/.test(l) : /\bWARNING\b/.test(l)));

  return (
    <div className="grid gap-5">
      <div className="grid gap-2 sm:grid-cols-3">
        <Info label="Casa" value={info.name} />
        <Info label="Versión de Home Assistant" value={info.version} />
        <Info label="Zona horaria" value={info.timeZone} />
      </div>

      <section className="grid gap-2">
        <h2 className="text-sm font-semibold">Mantenimiento</h2>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <Button
            variant="outline"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await haCheckConfig();
                setMessage(r?.error ? { tone: "error", text: r.error } : { tone: "ok", text: r?.info ?? "Configuración válida." });
              })
            }
          >
            {pending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Comprobar configuración
          </Button>
          <Button variant="outline" onClick={() => call("backup", "create", {}).then((r) => !r.error && setMessage({ tone: "ok", text: "Copia de seguridad en marcha. Aparecerá en HA › Copias de seguridad." }))}>
            <Archive /> Crear copia de seguridad
          </Button>
          <Button variant="outline" onClick={() => call("homeassistant", "reload_all", {}, { confirm: "¿Recargar toda la configuración YAML de Home Assistant?" })}>
            <RefreshCw /> Recargar todo
          </Button>
          <Button variant="outline" className="text-destructive" onClick={() => call("homeassistant", "restart", {}, { confirm: "¿Reiniciar Home Assistant? La casa dejará de responder un par de minutos." })}>
            <Power /> Reiniciar Home Assistant
          </Button>
        </div>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {RELOADS.map(([d, s, l]) => (
            <button key={l} onClick={() => call(d, s, {}).then((r) => !r.error && setMessage({ tone: "ok", text: `${l}: recargado.` }))} className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground">
              Recargar {l.toLowerCase()}
            </button>
          ))}
        </div>
      </section>

      <section className="grid gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          Actualizaciones
          {pendingUpdates.length > 0 && <span className="rounded-full bg-warning/20 px-2 text-[11px] text-warning">{pendingUpdates.length} pendientes</span>}
        </h2>
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
          {updates.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-[13px]">
              <button onClick={() => open(u.id)} className="min-w-0 flex-[1_1_12rem] text-left">
                <span className="block font-medium wrap-anywhere">{String(u.attrs.title ?? u.name)}</span>
                <span className="text-[11px] text-muted-foreground">
                  {String(u.attrs.installed_version ?? "–")}
                  {u.state === "on" ? ` → ${String(u.attrs.latest_version ?? "")}` : " · al día"}
                </span>
              </button>
              {u.state === "on" && (
                <Button size="sm" onClick={() => call("update", "install", { entity_id: u.id, backup: true }, { confirm: `¿Instalar ${String(u.attrs.title ?? u.name)} ${String(u.attrs.latest_version ?? "")}?` })}>
                  <Download /> Instalar
                </Button>
              )}
            </li>
          ))}
          {!updates.length && <li className="p-6 text-center text-xs text-muted-foreground">{loaded ? "Sin información de actualizaciones." : "Cargando…"}</li>}
        </ul>
      </section>

      <section className="grid gap-2">
        <h2 className="text-sm font-semibold">Abrir en Home Assistant</h2>
        <p className="text-xs text-muted-foreground">Añadir integraciones y dispositivos, gestionar usuarios o complementos se hace con los asistentes de Home Assistant.</p>
        <div className="flex flex-wrap gap-1.5">
          {LINKS.map(([l, p]) => (
            <a key={p} href={`${info.url}${p}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs hover:bg-accent">
              {l} <ExternalLink className="size-3" />
            </a>
          ))}
        </div>
      </section>

      <section className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold">Registro de errores</h2>
          <div className="ml-auto flex gap-1 text-xs">
            {(
              [
                ["error", "Errores"],
                ["warning", "Avisos"],
                ["all", "Todo"],
              ] as const
            ).map(([k, l]) => (
              <button key={k} onClick={() => setFilter(k)} className={cn("rounded-full border px-2.5 py-1", filter === k ? "border-primary bg-primary/10" : "border-border text-muted-foreground")}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <pre className="max-h-[60dvh] overflow-auto rounded-xl border border-border bg-muted/30 p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap wrap-anywhere">
          {shown.length ? shown.join("\n") : "Nada que mostrar."}
        </pre>
      </section>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="truncate text-sm font-semibold">{value}</p>
    </div>
  );
}
