"use client";
import { useMemo, useState, useTransition } from "react";
import { Loader2, Play } from "lucide-react";
import { haFireEvent, haSetState, haTemplate } from "@/lib/actions/ha";
import { Button } from "@/components/ui/button";
import { CRITICAL } from "@/lib/ha/allowed";
import { cn } from "@/lib/utils";
import { useCasa } from "./store";
import { Input, Select, Textarea } from "@/components/ui/input";

type Svc = { name: string; title: string; description: string; target: boolean; response: boolean; fields: { key: string; name: string; description: string; required: boolean; example: string | null }[] };
type Dom = { domain: string; services: Svc[] };

const area = "w-full rounded-lg border border-border bg-muted/30 p-3 font-mono text-[12px] leading-relaxed";
const sel = "h-9 w-full rounded-lg border border-border bg-background px-2 text-[13px]";

export function DevTools({ services, events }: { services: Dom[]; events: string[] }) {
  const [tab, setTab] = useState<"acciones" | "plantillas" | "eventos" | "estados">("acciones");
  return (
    <div className="grid gap-4">
      <nav className="flex w-fit gap-1 rounded-lg bg-muted p-1 text-xs">
        {(
          [
            ["acciones", "Acciones"],
            ["plantillas", "Plantillas"],
            ["eventos", "Eventos"],
            ["estados", "Estados"],
          ] as const
        ).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={cn("rounded-md px-3 py-1.5", tab === k ? "bg-background font-medium shadow-sm" : "text-muted-foreground")}>
            {l}
          </button>
        ))}
      </nav>
      {tab === "acciones" && <Actions services={services} />}
      {tab === "plantillas" && <Templates />}
      {tab === "eventos" && <Events events={events} />}
      {tab === "estados" && <States />}
    </div>
  );
}

function Actions({ services }: { services: Dom[] }) {
  const { call, states } = useCasa();
  const all = useMemo(() => services.flatMap((d) => d.services.map((s) => ({ ...s, domain: d.domain, key: `${d.domain}.${s.name}` }))).sort((a, b) => a.key.localeCompare(b.key)), [services]);
  const [key, setKey] = useState("light.turn_on");
  const svc = all.find((s) => s.key === key);
  const [entity, setEntity] = useState("");
  const [json, setJson] = useState("{}");
  const [out, setOut] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const entities = states.filter((s) => !svc || s.id.startsWith(`${svc.domain}.`) || ["homeassistant", "notify", "tts"].includes(svc.domain)).sort((a, b) => a.id.localeCompare(b.id));
  const example = () => {
    if (!svc) return;
    const o: Record<string, unknown> = {};
    for (const f of svc.fields) if (f.example != null) o[f.key] = JSON.parse(f.example);
    setJson(JSON.stringify(o, null, 2));
  };
  const run = () =>
    start(async () => {
      let data: Record<string, unknown>;
      try {
        data = json.trim() ? JSON.parse(json) : {};
      } catch (e) {
        return setOut({ ok: false, text: `JSON no válido: ${(e as Error).message}` });
      }
      if (entity) data.entity_id = entity;
      const [d, s] = key.split(".");
      const critical = CRITICAL.has(key);
      const r = await call(d, s, data, { confirm: critical ? `«${key}» es una acción delicada. ¿Ejecutarla?` : undefined, response: !!svc?.response });
      setOut(r.error ? { ok: false, text: r.error } : { ok: true, text: r.response !== undefined ? JSON.stringify(r.response, null, 2) : "Hecho." });
    });
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
      <div className="grid content-start gap-3">
        <label className="grid gap-1.5 text-xs text-muted-foreground">
          Acción
          <Input list="ha-services" value={key} onChange={(e) => setKey(e.target.value.trim())} className={sel} placeholder="dominio.servicio" />
          <datalist id="ha-services">
            {all.map((s) => (
              <option key={s.key} value={s.key}>
                {s.title}
              </option>
            ))}
          </datalist>
        </label>
        {svc && <p className="text-xs text-muted-foreground">{svc.description || svc.title}</p>}
        {(!svc || svc.target) && (
          <label className="grid gap-1.5 text-xs text-muted-foreground">
            Entidad (opcional)
            <Select value={entity} onChange={(e) => setEntity(e.target.value)} className={sel}>
              <option value="">— ninguna —</option>
              {entities.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.id})
                </option>
              ))}
            </Select>
          </label>
        )}
        <label className="grid gap-1.5 text-xs text-muted-foreground">
          <span className="flex items-center">
            Datos (JSON)
            {svc?.fields.some((f) => f.example != null) && (
              <Button variant="ghost" size="sm" type="button" onClick={example} className="ml-auto">
                Rellenar ejemplo
              </Button>
            )}
          </span>
          <Textarea emoji={false} value={json} onChange={(e) => setJson(e.target.value)} rows={8} spellCheck={false} className={area} />
        </label>
        <Button onClick={run} disabled={pending || !/^[a-z0-9_]+\.[a-z0-9_]+$/.test(key)}>
          {pending ? <Loader2 className="animate-spin" /> : <Play />} Ejecutar acción
        </Button>
        {out && <pre className={cn("max-h-72 overflow-auto rounded-lg border p-3 text-[12px] wrap-anywhere whitespace-pre-wrap", out.ok ? "border-border bg-muted/30" : "border-destructive/40 bg-destructive/10 text-destructive")}>{out.text}</pre>}
      </div>
      {svc && svc.fields.length > 0 && (
        <div className="grid content-start gap-2 rounded-xl border border-border p-3">
          <p className="text-xs font-medium">Campos de {key}</p>
          <dl className="grid gap-2 text-[12px]">
            {svc.fields.map((f) => (
              <div key={f.key}>
                <dt className="font-mono">
                  {f.key}
                  {f.required && <span className="text-destructive"> *</span>}
                  {f.example && <span className="ml-2 text-muted-foreground">ej. {f.example}</span>}
                </dt>
                <dd className="text-muted-foreground">{f.description || f.name}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}

function Templates() {
  const [tpl, setTpl] = useState("Hay {{ states.light | selectattr('state','eq','on') | list | count }} luces encendidas.\nTemperatura: {{ states('sensor.temperatura') }}");
  const [out, setOut] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Textarea emoji={false} value={tpl} onChange={(e) => setTpl(e.target.value)} rows={12} spellCheck={false} className={area} aria-label="Plantilla" />
      <div className="grid content-start gap-2">
        <Button
          onClick={() =>
            start(async () => {
              const r = await haTemplate(tpl);
              setOut(r.error ? { ok: false, text: r.error } : { ok: true, text: r.result ?? "" });
            })
          }
          disabled={pending}
        >
          {pending ? <Loader2 className="animate-spin" /> : <Play />} Evaluar plantilla
        </Button>
        {out && <pre className={cn("min-h-24 overflow-auto rounded-lg border p-3 text-[12px] whitespace-pre-wrap wrap-anywhere", out.ok ? "border-border bg-muted/30" : "border-destructive/40 bg-destructive/10 text-destructive")}>{out.text}</pre>}
      </div>
    </div>
  );
}

function Events({ events }: { events: string[] }) {
  const [type, setType] = useState("");
  const [json, setJson] = useState("{}");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="grid max-w-2xl gap-3">
      <label className="grid gap-1.5 text-xs text-muted-foreground">
        Tipo de evento
        <Input list="ha-events" value={type} onChange={(e) => setType(e.target.value.trim())} className={sel} placeholder="mi_evento" />
        <datalist id="ha-events">
          {events.map((e) => (
            <option key={e} value={e} />
          ))}
        </datalist>
      </label>
      <Textarea emoji={false} value={json} onChange={(e) => setJson(e.target.value)} rows={6} spellCheck={false} className={area} aria-label="Datos del evento" />
      <Button
        disabled={pending || !type}
        onClick={() =>
          start(async () => {
            let data: Record<string, unknown>;
            try {
              data = JSON.parse(json || "{}");
            } catch (e) {
              return setMsg({ ok: false, text: `JSON no válido: ${(e as Error).message}` });
            }
            const r = await haFireEvent(type, data);
            setMsg(r?.error ? { ok: false, text: r.error } : { ok: true, text: r?.info ?? "Hecho." });
          })
        }
      >
        Lanzar evento
      </Button>
      {msg && <p className={cn("text-xs", msg.ok ? "text-success" : "text-destructive")}>{msg.text}</p>}
    </div>
  );
}

function States() {
  const { states } = useCasa();
  const [id, setId] = useState("");
  const cur = states.find((s) => s.id === id);
  const [state, setState] = useState("");
  const [json, setJson] = useState("{}");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="grid max-w-2xl gap-3">
      <p className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">Cambia cómo Home Assistant representa una entidad (útil para pruebas). No mueve el dispositivo real y se sobrescribe con la próxima actualización.</p>
      <Select
        value={id}
        onChange={(e) => {
          setId(e.target.value);
          const s = states.find((x) => x.id === e.target.value);
          setState(s?.state ?? "");
          setJson(JSON.stringify(s?.attrs ?? {}, null, 2));
        }}
        className={sel}
        aria-label="Entidad"
      >
        <option value="">Elige una entidad…</option>
        {[...states].sort((a, b) => a.id.localeCompare(b.id)).map((s) => (
          <option key={s.id} value={s.id}>
            {s.id}
          </option>
        ))}
      </Select>
      {cur && (
        <>
          <Input value={state} onChange={(e) => setState(e.target.value)} className={sel} aria-label="Estado" />
          <Textarea emoji={false} value={json} onChange={(e) => setJson(e.target.value)} rows={10} spellCheck={false} className={area} aria-label="Atributos" />
          <Button
            disabled={pending}
            onClick={() =>
              start(async () => {
                let attrs: Record<string, unknown>;
                try {
                  attrs = JSON.parse(json || "{}");
                } catch (e) {
                  return setMsg({ ok: false, text: `JSON no válido: ${(e as Error).message}` });
                }
                const r = await haSetState(id, state, attrs);
                setMsg(r?.error ? { ok: false, text: r.error } : { ok: true, text: r?.info ?? "Hecho." });
              })
            }
          >
            Fijar estado
          </Button>
        </>
      )}
      {msg && <p className={cn("text-xs", msg.ok ? "text-success" : "text-destructive")}>{msg.text}</p>}
    </div>
  );
}
