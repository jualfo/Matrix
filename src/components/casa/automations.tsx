"use client";
import { useState, useTransition } from "react";
import { Bot, Loader2, Pencil, Play, Plus, Power, ScrollText, Sparkles, Trash2 } from "lucide-react";
import { haDeleteConfig, haLoadConfig, haSaveConfig } from "@/lib/actions/ha";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useCasa, type St } from "./store";
import { ago } from "./controls";

type Kind = "automation" | "script" | "scene";
const LABEL: Record<Kind, string> = { automation: "Automatizaciones", script: "Scripts", scene: "Escenas" };
const ICON = { automation: Bot, script: ScrollText, scene: Sparkles };

const TEMPLATES: Record<Kind, Record<string, unknown>> = {
  automation: {
    alias: "Nueva automatización",
    description: "",
    mode: "single",
    triggers: [{ trigger: "time", at: "19:00:00" }],
    conditions: [],
    actions: [{ action: "light.turn_on", target: { entity_id: "light.sala" } }],
  },
  script: { alias: "Nuevo script", mode: "single", sequence: [{ action: "notify.notify", data: { message: "Hola desde Matrix" } }] },
  scene: { name: "Nueva escena", entities: { "light.sala": { state: "on", brightness: 128 } } },
};

/** Id de configuración: automatizaciones y escenas lo traen en atributos; los scripts usan su object_id. */
const configId = (k: Kind, s: St) => (k === "script" ? s.id.split(".")[1] : typeof s.attrs.id === "string" ? s.attrs.id : null);

/** Id nuevo como los que crea el editor de HA (marca de tiempo; los scripts necesitan un object_id). */
function newConfigId(k: Kind) {
  const t = Date.now();
  return k === "script" ? `matrix_${t.toString(36)}` : String(t);
}

export function Automations() {
  const { states, call, now, setMessage } = useCasa();
  const [editing, setEditing] = useState<{ kind: Kind; id: string; isNew: boolean; text: string; name: string } | null>(null);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const of = (k: Kind) => states.filter((s) => s.id.startsWith(`${k}.`)).sort((a, b) => a.name.localeCompare(b.name, "es"));

  const edit = (k: Kind, s: St) =>
    start(async () => {
      const id = configId(k, s);
      if (!id) return setMessage({ tone: "error", text: "Esta está definida en YAML y no se puede editar desde aquí." });
      const r = await haLoadConfig(k, id);
      if (r.error) return setMessage({ tone: "error", text: r.error });
      setErr("");
      setEditing({ kind: k, id, isNew: false, text: JSON.stringify(r.config, null, 2), name: s.name });
    });
  const create = (k: Kind) => {
    const id = newConfigId(k);
    setErr("");
    setEditing({ kind: k, id, isNew: true, text: JSON.stringify(TEMPLATES[k], null, 2), name: TEMPLATES[k].alias as string ?? TEMPLATES[k].name });
  };
  const save = () =>
    start(async () => {
      let cfg: Record<string, unknown>;
      try {
        cfg = JSON.parse(editing!.text);
      } catch (e) {
        return setErr(`JSON no válido: ${(e as Error).message}`);
      }
      const r = await haSaveConfig(editing!.kind, editing!.id, cfg);
      if (r?.error) return setErr(r.error);
      setEditing(null);
      setMessage({ tone: "ok", text: r?.info ?? "Guardado." });
    });
  const remove = (k: Kind, s: St) =>
    start(async () => {
      const id = configId(k, s);
      if (!id || !window.confirm(`¿Eliminar «${s.name}» de Home Assistant? No se puede deshacer.`)) return;
      const r = await haDeleteConfig(k, id);
      if (r?.error) setMessage({ tone: "error", text: r.error });
      else setMessage({ tone: "ok", text: `«${s.name}» eliminada.` });
    });

  return (
    <div className="grid gap-5">
      {(["automation", "script", "scene"] as Kind[]).map((k) => {
        const I = ICON[k];
        const rows = of(k);
        return (
          <section key={k} className="grid gap-2">
            <div className="flex items-center gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <I className="size-4 text-muted-foreground" /> {LABEL[k]}
                <span className="text-[11px] font-normal text-muted-foreground">{rows.length}</span>
              </h2>
              <Button size="sm" variant="outline" className="ml-auto" onClick={() => create(k)}>
                <Plus /> Nueva
              </Button>
            </div>
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
              {rows.map((s) => {
                const on = s.state === "on";
                return (
                  <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
                    {k === "automation" && <span className={cn("size-2 shrink-0 rounded-full", on ? "bg-success" : "bg-muted-foreground/50")} />}
                    <div className="min-w-0 flex-[1_1_12rem]">
                      <p className="text-[13px] font-medium wrap-anywhere">{s.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {k === "scene" ? (s.state && s.state !== "unknown" ? `Última vez ${ago(s.state, now)}` : "Nunca activada") : s.attrs.last_triggered ? `Última vez ${ago(String(s.attrs.last_triggered), now)}` : "Nunca"}
                        {k === "automation" && !on && " · desactivada"}
                      </p>
                    </div>
                    <div className="ml-auto flex items-center gap-1">
                      {k === "automation" && (
                        <Button size="sm" variant="ghost" onClick={() => call("automation", on ? "turn_off" : "turn_on", { entity_id: s.id }, { guess: on ? "off" : "on" })} title={on ? "Desactivar" : "Activar"}>
                          <Power className={on ? "text-success" : ""} /> <span className="max-sm:hidden">{on ? "Desactivar" : "Activar"}</span>
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => call(k === "automation" ? "automation" : k, k === "automation" ? "trigger" : "turn_on", { entity_id: s.id })} title="Ejecutar ahora">
                        <Play /> <span className="max-sm:hidden">Ejecutar</span>
                      </Button>
                      <Button size="icon-sm" variant="ghost" onClick={() => edit(k, s)} aria-label={`Editar ${s.name}`} disabled={pending}>
                        <Pencil />
                      </Button>
                      <Button size="icon-sm" variant="ghost" onClick={() => remove(k, s)} aria-label={`Eliminar ${s.name}`} className="hover:text-destructive" disabled={pending}>
                        <Trash2 />
                      </Button>
                    </div>
                  </li>
                );
              })}
              {!rows.length && <li className="p-6 text-center text-xs text-muted-foreground">No hay {LABEL[k].toLowerCase()}.</li>}
            </ul>
          </section>
        );
      })}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent
          title={editing ? `${editing.isNew ? "Nueva" : "Editar"}: ${editing.name}` : ""}
          description="Configuración en JSON, igual que el editor de Home Assistant (en YAML). Al guardar se recarga en HA."
          className="max-w-3xl"
        >
          {editing && (
            <div className="grid gap-3">
              <textarea
                value={editing.text}
                onChange={(e) => setEditing({ ...editing, text: e.target.value })}
                spellCheck={false}
                rows={20}
                className="min-h-[50dvh] w-full rounded-lg border border-border bg-muted/30 p-3 font-mono text-[12px] leading-relaxed"
                aria-label="Configuración"
              />
              {err && <p className="text-xs text-destructive">{err}</p>}
              <div className="flex items-center justify-between gap-2">
                <a href="https://www.home-assistant.io/docs/automation/basics/" target="_blank" rel="noreferrer" className="text-xs text-muted-foreground underline">
                  Guía de disparadores, condiciones y acciones
                </a>
                <Button onClick={save} disabled={pending}>
                  {pending && <Loader2 className="animate-spin" />} Guardar en Home Assistant
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
