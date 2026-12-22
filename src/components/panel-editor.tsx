"use client";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, SlidersHorizontal } from "lucide-react";
import { Dialog, DialogContent, DialogTrigger } from "./ui/dialog";
import { Button } from "./ui/button";
import { Switch } from "./ui/switch";
import { Select } from "./ui/input";
import { MODULES } from "@/lib/modules";
import { accents, defaults, moveWidget, widgets, type Panel } from "@/lib/panel";
import { savePanel } from "@/lib/actions/panel";
import { Button } from "@/components/ui/button";

export function PanelEditor({ initial }: { initial: Panel }) {
  const [open, setOpen] = useState(false);
  const [prefs, set] = useState(initial);
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  return <Dialog open={open} onOpenChange={v => { if (!pending) { set(initial); setError(false); setOpen(v); } }}>
    <DialogTrigger asChild><Button variant="outline" size="sm"><SlidersHorizontal />Personalizar</Button></DialogTrigger>
    <DialogContent title="Personalizar inicio" description="Elige los paneles y el orden en que aparecen. Los cambios se guardan en tu cuenta.">
      <div className="divide-y rounded-xl border px-3">
        {prefs.order.map((id, i) => <div key={id} className="flex items-center gap-1 py-1 text-sm">
          <Switch aria-label={widgets[id]} checked={!prefs.hidden.includes(id)} disabled={prefs.hidden.length === 4 && !prefs.hidden.includes(id)}
            onCheckedChange={show => set({ ...prefs, hidden: show ? prefs.hidden.filter(k => k !== id) : [...prefs.hidden, id] })} />
          <span className="mr-auto min-w-0 px-1">{widgets[id]}</span>
          {[-1,1].map(d => <Button key={d} variant="ghost" size="icon" className="shrink-0" disabled={!prefs.order[i+d]} aria-label={(d < 0 ? "Subir " : "Bajar ") + widgets[id]}
            onClick={() => set({ ...prefs, order: moveWidget(prefs.order, i, d) })}>{d < 0 ? <ArrowUp/> : <ArrowDown/>}</Button>)}
        </div>)}
      </div>
      <fieldset className="min-w-0"><legend className="mb-2 text-sm font-medium">Accesos rápidos · {prefs.shortcuts.length}/8</legend>
        <div className="flex flex-wrap gap-1">{MODULES.filter(m => m.ready && m.id !== "inicio").map(m => {
          const active = prefs.shortcuts.includes(m.id);
          return <Button key={m.id} size="sm" variant={active ? "default" : "outline"} aria-pressed={active}
            disabled={!active && prefs.shortcuts.length >= 8} onClick={() => set({ ...prefs, shortcuts: active ? prefs.shortcuts.filter(k => k !== m.id) : [...prefs.shortcuts,m.id] })}>
            <m.icon />{m.label}</Button>;
        })}</div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-2 text-sm">Acento
        {Object.entries(accents).map(([name,color]) => <Button variant="ghost" size="icon-sm" key={name} aria-label={name} aria-pressed={prefs.accent === name}
           style={{ backgroundColor: color }}
          onClick={() => set({ ...prefs, accent: name as Panel["accent"] })} />)}
      </div>
      <label className="grid gap-1 text-sm">Tipografía<Select value={prefs.font} onChange={e => set({ ...prefs, font: e.target.value as Panel["font"] })}>
        <option value="normal">Matrix</option><option value="system">Sistema</option><option value="large">Texto ampliado</option>
      </Select></label>
      <Switch label="Densidad compacta" checked={prefs.compact} onCheckedChange={compact => set({ ...prefs, compact })} />
      {error && <p role="alert" className="text-sm text-destructive">No se pudieron guardar los cambios. Inténtalo de nuevo.</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" disabled={pending} onClick={() => set(defaults)}>Restablecer</Button>
        <Button disabled={pending} onClick={() => start(async () => {
          try { await savePanel(prefs); setOpen(false); } catch { setError(true); }
        })}>{pending ? "Guardando…" : "Guardar"}</Button>
      </div>
    </DialogContent>
  </Dialog>;
}
